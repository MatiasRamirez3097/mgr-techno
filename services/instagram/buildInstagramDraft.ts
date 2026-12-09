import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { CategoryModel } from "@/models/Category";
import { InstagramPostModel } from "@/models/InstagramPost";
import {
    collectHashtags,
    dailyDealCaptionValues,
    productCaptionValues,
    renderCaption,
} from "@/lib/instagram/caption";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import { getActiveDailyDeal } from "@/services/dailyDeals/getActiveDailyDeal";
import type { InstagramDraft, InstagramPostKind, InstagramSettingsDTO } from "@/types/shared/instagram";
import { getInstagramSettings } from "./getInstagramSettings";
import { loadPostProducts, type PostProduct } from "./loadPostProducts";

// Instagram admite carruseles de 2 a 10 imágenes
export const MAX_CAROUSEL_ITEMS = 10;

export interface ResolvedDraft extends InstagramDraft {
    products: PostProduct[];
    settings: InstagramSettingsDTO;
    dealDate: string | null;
}

async function hashtagsFor(settings: InstagramSettingsDTO, products: PostProduct[]): Promise<string[]> {
    await connectDB();
    const tree = await CategoryModel.find({}, { parentId: 1 }).lean<
        { _id: Types.ObjectId; parentId?: Types.ObjectId | null }[]
    >();
    return collectHashtags({
        defaultHashtags: settings.defaultHashtags,
        categoryHashtags: new Map(settings.categoryHashtags.map((c) => [c.categoryId, c.hashtags])),
        productCategoryIds: [...new Set(products.flatMap((p) => p.categoryIds))],
        tree: tree.map((c) => ({ id: c._id.toString(), parentId: c.parentId ? c.parentId.toString() : null })),
    });
}

const previewUrl = (productId: string, variant: InstagramPostKind) =>
    `/api/admin/instagram/image?productId=${productId}&variant=${variant}`;

/**
 * Borrador de un post: productos, descripción armada con la plantilla y vistas previas de las
 * imágenes. Lo usan la vista previa del admin, la publicación y el cron.
 */
export async function buildInstagramDraft(
    kind: InstagramPostKind,
    productId?: string,
): Promise<ResolvedDraft> {
    const settings = await getInstagramSettings();

    if (kind === "product") {
        const [product] = await loadPostProducts(productId ? [productId] : []);
        if (!product) throw new BusinessError("No se encontró el producto.", 404);
        const hashtags = await hashtagsFor(settings, [product]);
        return {
            kind,
            productIds: [product.id],
            productNames: [product.name],
            caption: renderCaption(
                settings.productCaptionTemplate,
                productCaptionValues(product, settings.keyword, hashtags),
            ),
            previewImageUrls: [previewUrl(product.id, kind)],
            alreadyPublished: false,
            products: [product],
            settings,
            dealDate: null,
        };
    }

    const deal = await getActiveDailyDeal();
    const products = (await loadPostProducts(deal?.productIds ?? []))
        .filter((p) => p.visible)
        .slice(0, MAX_CAROUSEL_ITEMS);
    if (!deal || products.length === 0) throw new BusinessError("Hoy no hay ofertas del día vigentes.", 404);

    const dealDate = todayInStoreTimeZone();
    await connectDB();
    const alreadyPublished = Boolean(await InstagramPostModel.exists({ kind: "daily_deal", dealDate }));
    const hashtags = await hashtagsFor(settings, products);
    return {
        kind,
        productIds: products.map((p) => p.id),
        productNames: products.map((p) => p.name),
        caption: renderCaption(
            settings.dailyDealCaptionTemplate,
            dailyDealCaptionValues(products, settings.keyword, hashtags),
        ),
        previewImageUrls: products.map((p) => previewUrl(p.id, kind)),
        alreadyPublished,
        products,
        settings,
        dealDate,
    };
}
