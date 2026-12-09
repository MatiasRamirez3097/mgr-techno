import { BusinessError } from "@/lib/errors/BusinessError";
import { getInstagramSettings } from "./getInstagramSettings";
import { buildInstagramDraft } from "./buildInstagramDraft";
import { publishInstagramPost } from "./publishInstagramPost";

export type AutoPublishResult =
    | { status: "published"; mediaId: string }
    | { status: "skipped"; reason: "disabled" | "not_configured" | "no_deal" | "already_published" };

/**
 * Publica el carrusel de las ofertas del día si está activado y todavía no se publicó el de hoy.
 * Lo llaman el cron de Instagram y el horario de Invid (por si la oferta se generó tarde).
 */
export async function autoPublishDailyDeals(): Promise<AutoPublishResult> {
    if (!process.env.INSTAGRAM_ACCESS_TOKEN?.trim()) return { status: "skipped", reason: "not_configured" };
    const settings = await getInstagramSettings();
    if (!settings.autoPublishDailyDeals) return { status: "skipped", reason: "disabled" };

    let draft;
    try {
        draft = await buildInstagramDraft("daily_deal");
    } catch (error) {
        if (error instanceof BusinessError) return { status: "skipped", reason: "no_deal" };
        throw error;
    }
    if (draft.alreadyPublished) return { status: "skipped", reason: "already_published" };

    const post = await publishInstagramPost(
        { kind: "daily_deal", caption: draft.caption },
        { publishedBy: "auto", skipIfPublishedToday: true },
    );
    return post ? { status: "published", mediaId: post.mediaId } : { status: "skipped", reason: "already_published" };
}
