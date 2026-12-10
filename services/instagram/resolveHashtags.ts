import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { brandHashtagsFor, collectHashtags } from "@/lib/instagram/caption";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import { CategoryModel } from "@/models/Category";
import { InstagramDailyHashtagsModel } from "@/models/InstagramDailyHashtags";
import type { InstagramSettingsDTO } from "@/types/shared/instagram";
import type { PostProduct } from "./loadPostProducts";

/** Hashtags del día cargados para hoy: de un producto, o los del carrusel (productId null) */
async function findDailyHashtags(productId: string | null): Promise<string[] | undefined> {
    const doc = await InstagramDailyHashtagsModel.findOne(
        { dealDate: todayInStoreTimeZone(), productId },
        { hashtags: 1 },
    ).lean<{ hashtags: string[] }>();
    return doc?.hashtags?.length ? doc.hashtags : undefined;
}

/**
 * Hashtags de un post o historia (como mucho MAX_HASHTAGS). Con los de marca: primero los
 * generales (fijos), después la marca de cada producto y, si falta completar, los de las
 * categorías. Sin marca: primero los de las categorías y después los generales. Si la tarea
 * programada cargó hashtags del día para ese producto (o para el carrusel), van después de los
 * generales y antes que la marca.
 */
export async function resolveHashtags(settings: InstagramSettingsDTO, products: PostProduct[]): Promise<string[]> {
    await connectDB();
    const [tree, dailyHashtags] = await Promise.all([
        CategoryModel.find({}, { parentId: 1 }).lean<{ _id: Types.ObjectId; parentId?: Types.ObjectId | null }[]>(),
        products.length === 0 ? undefined : findDailyHashtags(products.length === 1 ? products[0].id : null),
    ]);
    return collectHashtags({
        defaultHashtags: settings.defaultHashtags,
        categoryHashtags: new Map(settings.categoryHashtags.map((c) => [c.categoryId, c.hashtags])),
        productCategoryIds: [...new Set(products.flatMap((p) => p.categoryIds))],
        tree: tree.map((c) => ({ id: c._id.toString(), parentId: c.parentId ? c.parentId.toString() : null })),
        brandHashtags: settings.brandHashtags ? brandHashtagsFor(products.map((p) => p.brand)) : undefined,
        dailyHashtags,
    });
}
