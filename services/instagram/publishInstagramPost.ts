import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { uploadGeneratedJpeg } from "@/lib/cloudinary";
import { validateCaption } from "@/lib/instagram/caption";
import {
    createCarouselContainer,
    createImageContainer,
    getMediaPermalink,
    publishContainer,
    waitForContainer,
} from "@/lib/instagram/graph";
import { renderPostImage } from "@/lib/instagram/postImage";
import { instagramPublishSchema } from "@/lib/validators/instagramSchema";
import { InstagramPostModel } from "@/models/InstagramPost";
import type { InstagramPostDTO } from "@/types/shared/instagram";
import { buildInstagramDraft } from "./buildInstagramDraft";
import { clearInstagramError, getInstagramAccess, recordInstagramError } from "./instagramAccess";
import { mapInstagramPost, type InstagramPostDoc } from "./mapInstagramPost";

const IMAGE_FOLDER = "mgrtechno/instagram";

/**
 * Publica un post en Instagram: genera las imágenes, las sube a Cloudinary (Instagram las baja de
 * una URL pública), crea los contenedores, espera a que estén listos y publica. Guarda qué
 * productos muestra para que el bot de DMs responda con el link correcto.
 */
export async function publishInstagramPost(
    data: unknown,
    { publishedBy = null, skipIfPublishedToday = false }: { publishedBy?: string | null; skipIfPublishedToday?: boolean } = {},
): Promise<InstagramPostDTO | null> {
    const input = instagramPublishSchema.parse(data);
    const draft = await buildInstagramDraft(input.kind, input.kind === "product" ? input.productId : undefined);
    if (skipIfPublishedToday && draft.alreadyPublished) return null;

    const caption = input.caption.trim();
    const captionError = validateCaption(caption);
    if (captionError) throw new BusinessError(captionError, 400);
    const hidden = draft.products.find((p) => !p.visible);
    if (hidden) {
        throw new BusinessError(`"${hidden.name}" no está visible en la tienda: el link no le serviría a nadie.`, 400);
    }

    const { token, userId } = await getInstagramAccess();
    try {
        const stamp = Date.now().toString(36);
        const imageUrls: string[] = [];
        for (const product of draft.products) {
            const png = await renderPostImage({
                name: product.name,
                brand: product.brand,
                price: product.price,
                regularPrice: product.regularPrice,
                imageUrl: product.imageUrl,
                variant: input.kind,
                keyword: draft.settings.keyword,
            });
            imageUrls.push(
                await uploadGeneratedJpeg({ buffer: png, folder: IMAGE_FOLDER, publicId: `${input.kind}-${product.id}-${stamp}` }),
            );
        }

        let containerId: string;
        if (imageUrls.length === 1) {
            containerId = await createImageContainer(token, userId, { imageUrl: imageUrls[0], caption });
        } else {
            const children: string[] = [];
            for (const imageUrl of imageUrls) {
                children.push(await createImageContainer(token, userId, { imageUrl, carouselItem: true }));
            }
            for (const child of children) await waitForContainer(token, child);
            containerId = await createCarouselContainer(token, userId, { children, caption });
        }
        await waitForContainer(token, containerId);
        const mediaId = await publishContainer(token, userId, containerId);
        const permalink = await getMediaPermalink(token, mediaId).catch(() => null);

        await connectDB();
        const post = await InstagramPostModel.create({
            mediaId,
            permalink,
            kind: input.kind,
            productIds: draft.productIds,
            dealDate: draft.dealDate,
            caption,
            keyword: draft.settings.keyword,
            imageUrls,
            publishedBy,
            publishedAt: new Date(),
        });
        await clearInstagramError();
        return mapInstagramPost(post.toObject() as InstagramPostDoc, new Map(draft.products.map((p) => [p.id, p.name])));
    } catch (error) {
        await recordInstagramError(error).catch(() => {});
        throw error;
    }
}
