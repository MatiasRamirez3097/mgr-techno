import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { MAX_HASHTAGS, collectHashtags, dedupeHashtags, normalizeHashtag } from "@/lib/instagram/caption";
import { CategoryModel } from "@/models/Category";
import type { InstagramSettingsDTO } from "@/types/shared/instagram";
import type { PostProduct } from "./loadPostProducts";
import { isAiHashtagsAvailable, suggestHashtags } from "./suggestHashtags";

interface CategoryLean {
    _id: Types.ObjectId;
    name: string;
    parentId?: Types.ObjectId | null;
}

/** Nombre de la categoría con sus superiores, de la más general a la más específica */
function categoryPath(id: string, byId: Map<string, CategoryLean>): string[] {
    const path: string[] = [];
    const visited = new Set<string>();
    let current = byId.get(id);
    while (current && !visited.has(current._id.toString())) {
        visited.add(current._id.toString());
        path.unshift(current.name);
        current = current.parentId ? byId.get(current.parentId.toString()) : undefined;
    }
    return path;
}

/**
 * Hashtags de un post o historia (como mucho MAX_HASHTAGS). Con la IA activada: primero los
 * generales (fijos), después los sugeridos por la IA y, si falta alguno, los de las categorías. Sin
 * IA (o si falla): primero los de las categorías y después los generales.
 */
export async function resolveHashtags(settings: InstagramSettingsDTO, products: PostProduct[]): Promise<string[]> {
    await connectDB();
    const categories = await CategoryModel.find({}, { name: 1, parentId: 1 }).lean<CategoryLean[]>();
    const tree = categories.map((c) => ({ id: c._id.toString(), parentId: c.parentId ? c.parentId.toString() : null }));
    const base = {
        defaultHashtags: settings.defaultHashtags,
        categoryHashtags: new Map(settings.categoryHashtags.map((c) => [c.categoryId, c.hashtags])),
        productCategoryIds: [...new Set(products.flatMap((p) => p.categoryIds))],
        tree,
    };

    if (!settings.aiHashtags || !isAiHashtagsAvailable()) return collectHashtags(base);

    const fixed = dedupeHashtags(settings.defaultHashtags.map(normalizeHashtag)).slice(0, MAX_HASHTAGS);
    const byId = new Map(categories.map((c) => [c._id.toString(), c]));
    const ai = await suggestHashtags({
        productIds: products.map((p) => p.id),
        products: products.map((p) => ({
            name: p.name,
            brand: p.brand,
            categories: p.categoryIds.length > 0 ? categoryPath(p.categoryIds[0], byId) : [],
        })),
        count: MAX_HASHTAGS - fixed.length,
        exclude: fixed,
    });
    return collectHashtags({ ...base, aiHashtags: ai ?? undefined });
}
