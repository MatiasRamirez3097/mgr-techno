import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { InstagramPostModel } from "@/models/InstagramPost";
import { InstagramCommentReplyModel } from "@/models/InstagramCommentReply";
import { replyToComment, sendPrivateReply } from "@/lib/instagram/graph";
import {
    buildDailyDealDm,
    buildProductDm,
    buildPublicReply,
    containsKeyword,
    type CommentEvent,
} from "@/lib/instagram/commentReply";
import { getInstagramSettings } from "./getInstagramSettings";
import { getInstagramAccess, recordInstagramError } from "./instagramAccess";
import { loadPostProducts } from "./loadPostProducts";
import { createInstagramLinks } from "./createInstagramLinks";
import { DAILY_DEALS_PATH, productPath } from "@/lib/instagram/shortLinks";

export type CommentOutcome = "duplicate" | "sent" | "skipped" | "failed";

const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === 11000;

/**
 * Responde un comentario del webhook: si tiene la palabra y es de un post publicado desde el admin,
 * manda el link por DM y (si está configurada) una respuesta pública. Cada comentario se procesa
 * una sola vez: Meta reintenta los avisos y el id del comentario es único en la colección.
 */
export async function handleInstagramComment(event: CommentEvent): Promise<CommentOutcome> {
    await connectDB();
    try {
        await InstagramCommentReplyModel.create({
            commentId: event.commentId,
            mediaId: event.mediaId,
            fromId: event.fromId,
            username: event.username,
            text: event.text.slice(0, 2200),
        });
    } catch (error) {
        if (isDuplicateKey(error)) return "duplicate";
        throw error;
    }

    const finish = (status: Exclude<CommentOutcome, "duplicate">, fields: Record<string, unknown> = {}) =>
        InstagramCommentReplyModel.updateOne({ commentId: event.commentId }, { $set: { status, ...fields } }).then(
            () => status,
        );

    // Un reintento de Meta ya no lo va a procesar (está registrado): cualquier error queda anotado
    try {
        return await respond(event, finish);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await recordInstagramError(error).catch(() => {});
        return finish("failed", { reason: message.slice(0, 500) });
    }
}

type Finish = (status: Exclude<CommentOutcome, "duplicate">, fields?: Record<string, unknown>) => Promise<CommentOutcome>;

async function respond(event: CommentEvent, finish: Finish): Promise<CommentOutcome> {
    const skip = (reason: string) => finish("skipped", { reason });

    const settings = await getInstagramSettings();
    if (!settings.autoReplyEnabled) return skip("Respuestas automáticas desactivadas");
    if (!containsKeyword(event.text, settings.keyword)) return skip("No tiene la palabra");

    const { token, userId } = await getInstagramAccess();
    if (event.accountId && event.accountId !== userId) return skip("El aviso es de otra cuenta de Instagram");
    // Comentarios de la propia cuenta (por ejemplo, su respuesta pública) no se responden
    if (event.fromId === userId) return skip("Comentario de la propia cuenta");
    if (!event.mediaId) return skip("Sin publicación");

    const post = await InstagramPostModel.findOne({ mediaId: event.mediaId }, { kind: 1, productIds: 1 }).lean<{
        _id: Types.ObjectId;
        kind: "product" | "daily_deal";
        productIds: Types.ObjectId[];
    }>();
    if (!post) return skip("El post no se publicó desde la tienda");
    await InstagramCommentReplyModel.updateOne({ commentId: event.commentId }, { $set: { post: post._id } });

    // Meta deja mandar un solo mensaje: si ya le respondimos en este post, no se insiste
    const alreadySent = await InstagramCommentReplyModel.exists({
        fromId: event.fromId,
        mediaId: event.mediaId,
        status: "sent",
    });
    if (alreadySent) return skip("Ya se le mandó el link por este post");

    const products = (await loadPostProducts(post.productIds.map(String))).filter((p) => p.visible);
    if (products.length === 0) return skip("Los productos del post ya no están visibles en la tienda");

    const username = event.username || "";
    // Un link corto por destino (cuenta los clics y atribuye la venta a este post)
    const linkOwner = { postId: post._id, commentId: event.commentId, fromId: event.fromId, username };
    let text: string;
    if (post.kind === "daily_deal") {
        const links = await createInstagramLinks(linkOwner, [
            ...products.map((p) => ({ targetPath: productPath(p.slug), productId: p.id })),
            { targetPath: DAILY_DEALS_PATH, productId: null },
        ]);
        const dealsLink = links.pop()!;
        text = buildDailyDealDm(
            settings.dmDailyDealTemplate,
            products.map((p, i) => ({ name: p.name, link: links[i] })),
            dealsLink,
            username,
        );
    } else {
        const [link] = await createInstagramLinks(linkOwner, [
            { targetPath: productPath(products[0].slug), productId: products[0].id },
        ]);
        text = buildProductDm(settings.dmProductTemplate, { name: products[0].name, link }, username);
    }

    const messageId = await sendPrivateReply(token, userId, event.commentId, text);

    // La respuesta pública es un extra: si falla, el DM ya salió
    let publicReplyId: string | null = null;
    let publicReplyError: string | null = null;
    const publicText = settings.publicReplyTemplate ? buildPublicReply(settings.publicReplyTemplate, username) : "";
    if (publicText) {
        try {
            publicReplyId = await replyToComment(token, event.parentId || event.commentId, publicText);
        } catch (error) {
            publicReplyError = (error instanceof Error ? error.message : String(error)).slice(0, 500);
        }
    }
    return finish("sent", { messageId, publicReplyId, publicReplyError, reason: null });
}
