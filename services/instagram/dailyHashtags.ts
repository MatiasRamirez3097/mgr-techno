import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { MAX_HASHTAGS } from "@/lib/instagram/caption";
import { SITE_URL, productPath } from "@/lib/instagram/shortLinks";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import { instagramDailyHashtagsSchema } from "@/lib/validators/instagramSchema";
import { CategoryModel } from "@/models/Category";
import { InstagramDailyHashtagsModel } from "@/models/InstagramDailyHashtags";
import { getActiveDailyDeal } from "@/services/dailyDeals/getActiveDailyDeal";
import { getInstagramSettings } from "./getInstagramSettings";
import { loadPostProducts } from "./loadPostProducts";
import { resolveHashtags } from "./resolveHashtags";

interface CategoryLean {
    _id: Types.ObjectId;
    name: string;
    parentId?: Types.ObjectId | null;
}

function categoryPath(id: string | undefined, byId: Map<string, CategoryLean>): string[] {
    const path: string[] = [];
    const visited = new Set<string>();
    let current = id ? byId.get(id) : undefined;
    while (current && !visited.has(current._id.toString())) {
        visited.add(current._id.toString());
        path.unshift(current.name);
        current = current.parentId ? byId.get(current.parentId.toString()) : undefined;
    }
    return path;
}

/**
 * Lo que necesita la tarea programada para elegir los hashtags: los productos de la oferta de hoy
 * (con marca, categoría y link) y los hashtags que la tienda usaría hoy para cada uno.
 */
export async function getDailyHashtagContext() {
    const deal = await getActiveDailyDeal();
    if (!deal) return { dealDate: todayInStoreTimeZone(), maxHashtags: MAX_HASHTAGS, products: [], carousel: null };

    const [products, settings, categories] = await Promise.all([
        loadPostProducts(deal.productIds),
        getInstagramSettings(),
        CategoryModel.find({}, { name: 1, parentId: 1 }).lean<CategoryLean[]>(),
    ]);
    const byId = new Map(categories.map((c) => [c._id.toString(), c]));
    const visible = products.filter((p) => p.visible);

    return {
        dealDate: todayInStoreTimeZone(),
        maxHashtags: MAX_HASHTAGS,
        fixedHashtags: settings.defaultHashtags,
        products: await Promise.all(
            visible.map(async (p) => ({
                productId: p.id,
                name: p.name,
                brand: p.brand,
                category: categoryPath(p.categoryIds[0], byId).join(" > "),
                url: `${SITE_URL}${productPath(p.slug)}`,
                currentHashtags: await resolveHashtags(settings, [p]),
            })),
        ),
        carousel: { currentHashtags: visible.length > 0 ? await resolveHashtags(settings, visible) : [] },
    };
}

/**
 * Guarda los hashtags del día que manda la tarea programada. Sólo acepta productos de la oferta de
 * hoy; los que ya estaban cargados para hoy se reemplazan.
 */
export async function saveDailyHashtags(data: unknown): Promise<{ dealDate: string; saved: number }> {
    const input = instagramDailyHashtagsSchema.parse(data);
    const deal = await getActiveDailyDeal();
    if (!deal) throw new BusinessError("Hoy no hay ofertas del día vigentes.", 404);

    const inDeal = new Set(deal.productIds);
    const unknown = input.products.filter((p) => !inDeal.has(p.productId)).map((p) => p.productId);
    if (unknown.length > 0) {
        throw new BusinessError(`Estos productos no están en la oferta de hoy: ${unknown.join(", ")}`, 400);
    }

    const dealDate = todayInStoreTimeZone();
    const rows: { productId: string | null; hashtags: string[] }[] = [...input.products];
    if (input.carousel && input.carousel.length > 0) rows.push({ productId: null, hashtags: input.carousel });

    await connectDB();
    await Promise.all(
        rows.map((row) =>
            InstagramDailyHashtagsModel.updateOne(
                { dealDate, productId: row.productId },
                { $set: { hashtags: row.hashtags, createdAt: new Date() } },
                { upsert: true },
            ),
        ),
    );
    return { dealDate, saved: rows.length };
}
