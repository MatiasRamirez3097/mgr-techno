import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { InstagramPostModel } from "@/models/InstagramPost";
import { InstagramCommentReplyModel } from "@/models/InstagramCommentReply";
import { getMessagingUsername, replyToComment, sendDirectMessage, sendPrivateReply } from "@/lib/instagram/graph";
import {
    buildDailyDealDm,
    buildProductDm,
    buildPublicReply,
    containsKeyword,
    type CommentEvent,
    type StoryReplyEvent,
} from "@/lib/instagram/commentReply";
import { DAILY_DEALS_PATH, productPath } from "@/lib/instagram/shortLinks";
import type { InstagramSettingsDTO } from "@/types/shared/instagram";
import { getInstagramSettings } from "./getInstagramSettings";
import { getInstagramAccess, recordInstagramError } from "./instagramAccess";
import { loadPostProducts } from "./loadPostProducts";
import { createInstagramLinks } from "./createInstagramLinks";

export type CommentOutcome = "duplicate" | "sent" | "skipped" | "failed";

const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === 11000;

type Finish = (status: Exclude<CommentOutcome, "duplicate">, fields?: Record<string, unknown>) => Promise<CommentOutcome>;

/** Lo común a un comentario y a una respuesta a una historia */
interface Incoming {
    // Id del comentario o del mensaje (único)
    id: string;
    source: "comment" | "story_reply";
    accountId: string;
    fromId: string | null;
    username: string;
    text: string;
    mediaId: string | null;
}

interface Account {
    token: string;
    userId: string;
}

/**
 * Registra el aviso una sola vez (Meta reintenta hasta 36 h y el id es único en la colección) y lo
 * procesa; cualquier error queda anotado, porque un reintento ya no lo va a procesar.
 */
async function processOnce(
    incoming: Incoming,
    respond: (finish: Finish, settings: InstagramSettingsDTO, account: Account) => Promise<CommentOutcome>,
): Promise<CommentOutcome> {
    await connectDB();
    try {
        await InstagramCommentReplyModel.create({
            commentId: incoming.id,
            source: incoming.source,
            mediaId: incoming.mediaId,
            fromId: incoming.fromId,
            username: incoming.username,
            text: incoming.text.slice(0, 2200),
        });
    } catch (error) {
        if (isDuplicateKey(error)) return "duplicate";
        throw error;
    }

    const finish: Finish = (status, fields = {}) =>
        InstagramCommentReplyModel.updateOne({ commentId: incoming.id }, { $set: { status, ...fields } }).then(
            () => status,
        );

    try {
        const settings = await getInstagramSettings();
        if (!settings.autoReplyEnabled) return finish("skipped", { reason: "Respuestas automáticas desactivadas" });
        if (!containsKeyword(incoming.text, settings.keyword)) return finish("skipped", { reason: "No tiene la palabra" });

        const account = await getInstagramAccess();
        if (incoming.accountId && incoming.accountId !== account.userId) {
            return finish("skipped", { reason: "El aviso es de otra cuenta de Instagram" });
        }
        // Lo que escribe la propia cuenta (por ejemplo, su respuesta pública) no se responde
        if (incoming.fromId === account.userId) return finish("skipped", { reason: "Mensaje de la propia cuenta" });
        return await respond(finish, settings, account);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await recordInstagramError(error).catch(() => {});
        return finish("failed", { reason: message.slice(0, 500) });
    }
}

/**
 * Arma el DM con los links cortos del post o la historia. null si no hay que responder (el motivo
 * ya quedó anotado con finish).
 */
async function buildReply(
    incoming: Incoming,
    settings: InstagramSettingsDTO,
    finish: Finish,
): Promise<{ text: string } | { skipped: CommentOutcome }> {
    const skip = async (reason: string) => ({ skipped: await finish("skipped", { reason }) });
    if (!incoming.mediaId) return skip("Sin publicación");

    const post = await InstagramPostModel.findOne(
        { mediaId: incoming.mediaId },
        { kind: 1, format: 1, productIds: 1 },
    ).lean<{
        _id: Types.ObjectId;
        kind: "product" | "daily_deal";
        format?: "post" | "story";
        productIds: Types.ObjectId[];
    }>();
    if (!post) {
        return skip(
            incoming.source === "story_reply" ? "La historia no se publicó desde la tienda" : "El post no se publicó desde la tienda",
        );
    }
    await InstagramCommentReplyModel.updateOne({ commentId: incoming.id }, { $set: { post: post._id } });

    // Se manda un solo DM por persona y publicación: si ya le respondimos, no se insiste
    const alreadySent = await InstagramCommentReplyModel.exists({
        fromId: incoming.fromId,
        mediaId: incoming.mediaId,
        status: "sent",
    });
    if (alreadySent) return skip("Ya se le mandó el link por esta publicación");

    const products = (await loadPostProducts(post.productIds.map(String))).filter((p) => p.visible);
    if (products.length === 0) return skip("Los productos ya no están visibles en la tienda");

    const username = incoming.username;
    // Un link corto por destino (cuenta los clics y atribuye la venta a esta publicación)
    const linkOwner = { postId: post._id, commentId: incoming.id, fromId: incoming.fromId, username };

    // Las historias son de un solo producto (también las de ofertas del día)
    if (post.kind === "daily_deal" && post.format !== "story") {
        const links = await createInstagramLinks(linkOwner, [
            ...products.map((p) => ({ targetPath: productPath(p.slug), productId: p.id })),
            { targetPath: DAILY_DEALS_PATH, productId: null },
        ]);
        const dealsLink = links.pop()!;
        const text = buildDailyDealDm(
            settings.dmDailyDealTemplate,
            products.map((p, i) => ({ name: p.name, link: links[i] })),
            dealsLink,
            username,
        );
        return { text };
    }
    const [link] = await createInstagramLinks(linkOwner, [
        { targetPath: productPath(products[0].slug), productId: products[0].id },
    ]);
    return { text: buildProductDm(settings.dmProductTemplate, { name: products[0].name, link }, username) };
}

/**
 * Responde un comentario del webhook: si tiene la palabra y es de un post publicado desde el admin,
 * manda el link por DM (respuesta privada) y, si está configurada, una respuesta pública.
 */
export async function handleInstagramComment(event: CommentEvent): Promise<CommentOutcome> {
    const incoming: Incoming = {
        id: event.commentId,
        source: "comment",
        accountId: event.accountId,
        fromId: event.fromId,
        username: event.username || "",
        text: event.text,
        mediaId: event.mediaId,
    };
    return processOnce(incoming, async (finish, settings, { token, userId }) => {
        const reply = await buildReply(incoming, settings, finish);
        if ("skipped" in reply) return reply.skipped;

        const messageId = await sendPrivateReply(token, userId, event.commentId, reply.text);

        // La respuesta pública es un extra: si falla, el DM ya salió
        let publicReplyId: string | null = null;
        let publicReplyError: string | null = null;
        const publicText = settings.publicReplyTemplate
            ? buildPublicReply(settings.publicReplyTemplate, incoming.username)
            : "";
        if (publicText) {
            try {
                publicReplyId = await replyToComment(token, event.parentId || event.commentId, publicText);
            } catch (error) {
                publicReplyError = (error instanceof Error ? error.message : String(error)).slice(0, 500);
            }
        }
        return finish("sent", { messageId, publicReplyId, publicReplyError, reason: null });
    });
}

/**
 * Responde a quien contestó una historia publicada desde el admin con la palabra: le manda el link
 * del producto de esa historia por DM (dentro de las 24 h que permite Meta).
 */
export async function handleInstagramStoryReply(event: StoryReplyEvent): Promise<CommentOutcome> {
    const incoming: Incoming = {
        id: event.messageId,
        source: "story_reply",
        accountId: event.accountId,
        fromId: event.fromId,
        username: "",
        text: event.text,
        mediaId: event.storyId,
    };
    return processOnce(incoming, async (finish, settings, { token, userId }) => {
        // El aviso trae sólo el id: el usuario es para el saludo y el panel (si falla, va sin nombre)
        incoming.username = await getMessagingUsername(token, event.fromId).catch(() => "");
        if (incoming.username) {
            await InstagramCommentReplyModel.updateOne(
                { commentId: incoming.id },
                { $set: { username: incoming.username } },
            );
        }
        const reply = await buildReply(incoming, settings, finish);
        if ("skipped" in reply) return reply.skipped;
        const messageId = await sendDirectMessage(token, userId, event.fromId, reply.text);
        return finish("sent", { messageId, reason: null });
    });
}
