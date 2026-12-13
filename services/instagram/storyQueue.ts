import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import { MAX_SCHEDULED_STORIES, isStoriesStartReached, scheduleTimes } from "@/lib/instagram/storySchedule";
import { InstagramStoryQueueModel } from "@/models/InstagramStoryQueue";
import { ProductModel } from "@/models/Product";
import { getActiveDailyDeal } from "@/services/dailyDeals/getActiveDailyDeal";
import type { InstagramStoryQueueItemDTO } from "@/types/shared/instagram";
import { getInstagramSettings } from "./getInstagramSettings";
import { loadPostProducts } from "./loadPostProducts";
import { publishInstagramStory } from "./publishInstagramStory";

// Si una publicación quedó "publishing" más de esto, la función se cortó: se da por fallida
const STALE_PUBLISHING_MS = 10 * 60_000;
// Cada pasada del cron (cada 5 min) publica como mucho esto: cada historia tarda unos segundos
const MAX_PER_RUN = 2;

interface QueueLean {
    _id: Types.ObjectId;
    product: Types.ObjectId;
    dealDate: string;
    scheduledAt: Date;
    status: InstagramStoryQueueItemDTO["status"];
    scheduledBy?: string | null;
    error?: string | null;
    publishedAt?: Date | null;
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 300);

/**
 * Programa una historia por producto de las ofertas del día vigentes, separadas por el intervalo
 * de la configuración. `startNow` (a mano) arranca ya; si no, a la hora de inicio. Lanza
 * BusinessError si no hay ofertas o si ya están programadas.
 */
/** Si las historias de las ofertas de hoy ya están programadas o publicadas */
export async function hasDailyDealStoriesToday(now = new Date()): Promise<boolean> {
    await connectDB();
    return Boolean(
        await InstagramStoryQueueModel.exists({
            dealDate: todayInStoreTimeZone(now),
            status: { $in: ["pending", "publishing", "published"] },
        }),
    );
}

export async function scheduleDailyDealStories({
    scheduledBy,
    startNow,
    now = new Date(),
}: {
    scheduledBy: string;
    startNow: boolean;
    now?: Date;
}): Promise<number> {
    await connectDB();
    const dealDate = todayInStoreTimeZone(now);
    if (await hasDailyDealStoriesToday(now)) throw new BusinessError("Las historias de las ofertas de hoy ya están programadas.", 409);

    const deal = await getActiveDailyDeal(now);
    const products = (await loadPostProducts(deal?.productIds ?? []))
        .filter((p) => p.visible)
        .slice(0, MAX_SCHEDULED_STORIES);
    if (!deal || products.length === 0) throw new BusinessError("Hoy no hay ofertas del día vigentes.", 404);

    const settings = await getInstagramSettings();
    const times = scheduleTimes({
        date: dealDate,
        startTime: settings.storiesStartTime,
        intervalMinutes: settings.storiesIntervalMinutes,
        count: products.length,
        now,
        startNow,
    });
    // Las que caerían después del fin de la oferta no se programan
    const rows = products
        .map((p, i) => ({ product: p.id, dealDate, scheduledAt: times[i], scheduledBy }))
        .filter((r) => r.scheduledAt.getTime() < new Date(deal.endsAt).getTime());
    if (rows.length === 0) {
        throw new BusinessError("Con ese horario, ninguna historia sale antes de que termine la oferta.", 400);
    }
    await InstagramStoryQueueModel.insertMany(rows);
    return rows.length;
}

/** Cancela las historias de hoy que todavía no salieron. */
export async function cancelPendingStories(now = new Date()): Promise<number> {
    await connectDB();
    const { modifiedCount } = await InstagramStoryQueueModel.updateMany(
        { dealDate: todayInStoreTimeZone(now), status: "pending" },
        { $set: { status: "cancelled", error: "Cancelada desde el panel" } },
    );
    return modifiedCount;
}

export interface StoryRunResult {
    scheduled: number;
    published: number;
    failed: number;
}

/**
 * Pasada del cron de historias: si está activado y ya es la hora de inicio, programa las de hoy
 * (una vez por día: si se cancelaron a mano, no se vuelven a programar) y publica las que ya les
 * llegó la hora.
 */
export async function runStorySchedule(now = new Date()): Promise<StoryRunResult> {
    await connectDB();
    const result: StoryRunResult = { scheduled: 0, published: 0, failed: 0 };
    const dealDate = todayInStoreTimeZone(now);
    const settings = await getInstagramSettings();

    if (
        settings.autoPublishDailyDealStories &&
        isStoriesStartReached(dealDate, settings.storiesStartTime, now) &&
        !(await InstagramStoryQueueModel.exists({ dealDate }))
    ) {
        try {
            result.scheduled = await scheduleDailyDealStories({ scheduledBy: "auto", startNow: false, now });
        } catch (error) {
            // Sin ofertas hoy (o ya programadas a mano): nada que hacer
            if (!(error instanceof BusinessError)) throw error;
        }
    }

    // Una función que se cortó a mitad de una publicación deja la historia en "publishing"
    await InstagramStoryQueueModel.updateMany(
        { status: "publishing", attemptedAt: { $lt: new Date(now.getTime() - STALE_PUBLISHING_MS) } },
        { $set: { status: "failed", error: "Se cortó mientras se publicaba" } },
    );
    // Las de días anteriores que no salieron ya no corresponden (la oferta terminó)
    await InstagramStoryQueueModel.updateMany(
        { status: "pending", dealDate: { $lt: dealDate } },
        { $set: { status: "cancelled", error: "La oferta terminó antes de publicarla" } },
    );

    const deal = await getActiveDailyDeal(now);
    const inDeal = new Set((deal?.productIds ?? []).map(String));
    const soldOut = new Set(deal?.soldOutIds ?? []);
    for (let i = 0; i < MAX_PER_RUN; i++) {
        const item = await InstagramStoryQueueModel.findOneAndUpdate(
            { status: "pending", dealDate, scheduledAt: { $lte: now } },
            { $set: { status: "publishing", attemptedAt: new Date() } },
            { sort: { scheduledAt: 1 }, returnDocument: "after" },
        ).lean<QueueLean | null>();
        if (!item) break;

        // Si el producto salió de la oferta (cambió el precio o terminó), la historia no sale
        if (!inDeal.has(String(item.product))) {
            await InstagramStoryQueueModel.updateOne(
                { _id: item._id },
                { $set: { status: "cancelled", error: "El producto ya no está en la oferta del día" } },
            );
            continue;
        }
        // Si se agotó, la historia no sale: llevaría a una oferta que ya no se puede comprar
        if (soldOut.has(String(item.product))) {
            await InstagramStoryQueueModel.updateOne(
                { _id: item._id },
                { $set: { status: "cancelled", error: "El producto se agotó antes de publicar la historia" } },
            );
            continue;
        }
        try {
            const post = await publishInstagramStory(
                { productId: String(item.product), kind: "daily_deal" },
                { publishedBy: item.scheduledBy === "auto" ? "auto" : (item.scheduledBy ?? "programada") },
            );
            await InstagramStoryQueueModel.updateOne(
                { _id: item._id },
                { $set: { status: "published", post: post.id, publishedAt: new Date(), error: null } },
            );
            result.published++;
        } catch (error) {
            await InstagramStoryQueueModel.updateOne(
                { _id: item._id },
                { $set: { status: "failed", error: errorMessage(error) } },
            );
            result.failed++;
        }
    }
    return result;
}

/** Historias programadas de hoy, para el panel */
export async function listTodayStoryQueue(now = new Date()): Promise<InstagramStoryQueueItemDTO[]> {
    await connectDB();
    const items = await InstagramStoryQueueModel.find({ dealDate: todayInStoreTimeZone(now) })
        .sort({ scheduledAt: 1 })
        .lean<QueueLean[]>();
    const products = await ProductModel.find({ _id: { $in: items.map((i) => i.product) } }, { name: 1 }).lean<
        { _id: Types.ObjectId; name: string }[]
    >();
    const names = new Map(products.map((p) => [String(p._id), p.name]));
    return items.map((i) => ({
        id: String(i._id),
        productName: names.get(String(i.product)) ?? "(producto eliminado)",
        scheduledAt: new Date(i.scheduledAt).toISOString(),
        status: i.status,
        auto: i.scheduledBy === "auto",
        error: i.error ?? null,
        publishedAt: i.publishedAt ? new Date(i.publishedAt).toISOString() : null,
    }));
}
