import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { uploadGeneratedJpeg } from "@/lib/cloudinary";
import {
    InstagramApiError,
    createStoryContainer,
    getMediaPermalink,
    publishContainer,
    waitForContainer,
} from "@/lib/instagram/graph";
import { renderPostImage } from "@/lib/instagram/postImage";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import { instagramStorySchema } from "@/lib/validators/instagramSchema";
import { InstagramPostModel } from "@/models/InstagramPost";
import type { InstagramPostDTO } from "@/types/shared/instagram";
import { getInstagramSettings } from "./getInstagramSettings";
import { clearInstagramError, getInstagramAccess, recordInstagramError } from "./instagramAccess";
import { loadPostProducts } from "./loadPostProducts";
import { mapInstagramPost, type InstagramPostDoc } from "./mapInstagramPost";
import { resolveHashtags } from "./resolveHashtags";

const IMAGE_FOLDER = "mgrtechno/instagram";

/**
 * Publica una historia de un producto: imagen 9:16 con "Respondé {palabra}" (la API no permite
 * stickers ni links). Quien la responda con la palabra recibe el link por DM; por eso se guarda
 * qué producto muestra. La descripción lleva sólo los hashtags; si Meta no la acepta en una
 * historia, se publica sin descripción.
 */
export async function publishInstagramStory(
    data: unknown,
    { publishedBy = null }: { publishedBy?: string | null } = {},
): Promise<InstagramPostDTO> {
    const input = instagramStorySchema.parse(data);
    const [[product], settings] = await Promise.all([loadPostProducts([input.productId]), getInstagramSettings()]);
    if (!product) throw new BusinessError("No se encontró el producto.", 404);
    if (!product.visible) {
        throw new BusinessError(`"${product.name}" no está visible en la tienda: el link no le serviría a nadie.`, 400);
    }

    const { token, userId } = await getInstagramAccess();
    try {
        const png = await renderPostImage({
            name: product.name,
            brand: product.brand,
            price: product.price,
            regularPrice: product.regularPrice,
            imageUrl: product.imageUrl,
            variant: input.kind,
            keyword: settings.keyword,
            format: "story",
        });
        const imageUrl = await uploadGeneratedJpeg({
            buffer: png,
            folder: IMAGE_FOLDER,
            publicId: `story-${product.id}-${Date.now().toString(36)}`,
        });
        let caption = (await resolveHashtags(settings, [product])).join(" ");
        let containerId: string;
        try {
            containerId = await createStoryContainer(token, userId, imageUrl, caption);
        } catch (error) {
            if (!caption || !(error instanceof InstagramApiError)) throw error;
            console.warn("[instagram] La historia no aceptó descripción; se publica sin hashtags:", error.message);
            caption = "";
            containerId = await createStoryContainer(token, userId, imageUrl);
        }
        await waitForContainer(token, containerId);
        const mediaId = await publishContainer(token, userId, containerId);
        const permalink = await getMediaPermalink(token, mediaId).catch(() => null);

        await connectDB();
        const post = await InstagramPostModel.create({
            mediaId,
            permalink,
            kind: input.kind,
            format: "story",
            productIds: [product.id],
            dealDate: input.kind === "daily_deal" ? todayInStoreTimeZone() : null,
            keyword: settings.keyword,
            caption,
            imageUrls: [imageUrl],
            publishedBy,
            publishedAt: new Date(),
        });
        await clearInstagramError();
        return mapInstagramPost(post.toObject() as InstagramPostDoc, new Map([[product.id, product.name]]));
    } catch (error) {
        await recordInstagramError(error).catch(() => {});
        throw error;
    }
}
