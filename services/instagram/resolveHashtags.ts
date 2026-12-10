import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { brandHashtagsFor, collectHashtags } from "@/lib/instagram/caption";
import { CategoryModel } from "@/models/Category";
import type { InstagramSettingsDTO } from "@/types/shared/instagram";
import type { PostProduct } from "./loadPostProducts";

/**
 * Hashtags de un post o historia (como mucho MAX_HASHTAGS). Con los de marca: primero los
 * generales (fijos), después la marca de cada producto y, si falta completar, los de las
 * categorías. Sin marca: primero los de las categorías y después los generales.
 */
export async function resolveHashtags(settings: InstagramSettingsDTO, products: PostProduct[]): Promise<string[]> {
    await connectDB();
    const tree = await CategoryModel.find({}, { parentId: 1 }).lean<
        { _id: Types.ObjectId; parentId?: Types.ObjectId | null }[]
    >();
    return collectHashtags({
        defaultHashtags: settings.defaultHashtags,
        categoryHashtags: new Map(settings.categoryHashtags.map((c) => [c.categoryId, c.hashtags])),
        productCategoryIds: [...new Set(products.flatMap((p) => p.categoryIds))],
        tree: tree.map((c) => ({ id: c._id.toString(), parentId: c.parentId ? c.parentId.toString() : null })),
        brandHashtags: settings.brandHashtags ? brandHashtagsFor(products.map((p) => p.brand)) : undefined,
    });
}
