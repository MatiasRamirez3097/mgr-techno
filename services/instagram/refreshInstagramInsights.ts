import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { InstagramPostModel } from "@/models/InstagramPost";
import { getMediaCounts, getMediaInsights, InstagramApiError } from "@/lib/instagram/graph";
import {
    INSIGHT_METRICS,
    PERMISSION_HELP,
    STORY_INSIGHT_METRICS,
    isPermissionError,
    parseInsights,
    type InsightMetric,
    type PostInsights,
} from "@/lib/instagram/insights";
import { getInstagramAccess } from "./instagramAccess";

// Los posts más viejos casi no cambian: no vale la pena consultarlos todos los días
const REFRESH_DAYS = 90;
const MAX_POSTS = 60;

export interface InsightsRefreshResult {
    updated: number;
    failed: number;
    // Falta el permiso de Insights: se trajeron sólo me gusta y comentarios
    permissionError: string | null;
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 300);

/**
 * Trae de Meta las métricas de los posts de los últimos 90 días. Me gusta y comentarios salen del
 * post (permiso básico); alcance, vistas, guardados y compartidos, de Insights. Si Insights falla
 * por una métrica que ese post no tiene, se piden de a una.
 */
export async function refreshInstagramInsights({
    storiesOnly = false,
}: {
    // Sólo historias vigentes no actualizadas en la última hora (lo usa el cron de historias)
    storiesOnly?: boolean;
} = {}): Promise<InsightsRefreshResult> {
    await connectDB();
    const now = Date.now();
    const since = new Date(now - REFRESH_DAYS * 24 * 60 * 60 * 1000);
    // Las historias sólo tienen métricas mientras están publicadas (24 h)
    const storySince = new Date(now - 24 * 60 * 60 * 1000);
    const filter = storiesOnly
        ? {
              format: "story",
              publishedAt: { $gte: storySince },
              $or: [{ insightsUpdatedAt: null }, { insightsUpdatedAt: { $lt: new Date(now - 60 * 60 * 1000) } }],
          }
        : {
              publishedAt: { $gte: since },
              $or: [{ format: { $ne: "story" } }, { publishedAt: { $gte: storySince } }],
          };
    // Sin nada para actualizar no hace falta ni consultar la cuenta
    if (!(await InstagramPostModel.exists(filter))) return { updated: 0, failed: 0, permissionError: null };
    const { token } = await getInstagramAccess();
    const posts = await InstagramPostModel.find(filter, { mediaId: 1, format: 1 })
        .sort({ publishedAt: -1 })
        .limit(MAX_POSTS)
        .lean<{ _id: Types.ObjectId; mediaId: string; format?: "post" | "story" }[]>();

    const result: InsightsRefreshResult = { updated: 0, failed: 0, permissionError: null };

    async function fetchInsights(
        mediaId: string,
        metrics: readonly InsightMetric[],
    ): Promise<Partial<Record<InsightMetric, number | null>>> {
        if (result.permissionError) return {};
        try {
            return parseInsights(await getMediaInsights(token, mediaId, metrics));
        } catch (error) {
            if (error instanceof InstagramApiError && isPermissionError(error.code, error.message)) {
                result.permissionError = PERMISSION_HELP;
                return {};
            }
            // Una métrica que ese tipo de post no tiene hace fallar a todas: se piden de a una
            const out: Partial<Record<InsightMetric, number | null>> = {};
            for (const metric of metrics) {
                try {
                    Object.assign(out, parseInsights(await getMediaInsights(token, mediaId, [metric])));
                } catch {
                    out[metric] = null;
                }
            }
            return out;
        }
    }

    for (const post of posts) {
        try {
            // Las historias no tienen me gusta ni comentarios
            const counts =
                post.format === "story"
                    ? { likes: null, comments: null }
                    : await getMediaCounts(token, post.mediaId);
            const metrics = await fetchInsights(
                post.mediaId,
                post.format === "story" ? STORY_INSIGHT_METRICS : INSIGHT_METRICS,
            );
            const insights: PostInsights = {
                reach: metrics.reach ?? null,
                views: metrics.views ?? null,
                saved: metrics.saved ?? null,
                shares: metrics.shares ?? null,
                likes: counts.likes,
                comments: counts.comments,
            };
            await InstagramPostModel.updateOne(
                { _id: post._id },
                {
                    $set: {
                        insights,
                        insightsUpdatedAt: new Date(),
                        insightsError: result.permissionError ? "Falta el permiso de Insights" : null,
                    },
                },
            );
            result.updated++;
        } catch (error) {
            // Por ejemplo, el post se borró en Instagram: se guarda el error y se siguen los demás
            await InstagramPostModel.updateOne(
                { _id: post._id },
                { $set: { insightsError: errorMessage(error), insightsUpdatedAt: new Date() } },
            );
            result.failed++;
        }
    }
    return result;
}
