/**
 * Respuesta automática a quien comenta la palabra clave en un post publicado desde el admin:
 * link por DM (private reply) y, opcional, respuesta pública al comentario. Lógica pura: sin
 * base de datos ni llamadas a Meta.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { normalizeSearch } from "@/lib/search/normalize";

// Límite de Meta para el texto de un mensaje directo
export const MAX_DM_BYTES = 1000;
// Una respuesta pública a un comentario, como cualquier comentario
export const MAX_PUBLIC_REPLY_LENGTH = 300;

export const DEFAULT_DM_PRODUCT_TEMPLATE = [
    "¡Hola @{usuario}! 👋 Acá tenés el link de {nombre}:",
    "{link}",
    "",
    "Cualquier consulta, respondé este mensaje.",
].join("\n");

export const DEFAULT_DM_DAILY_DEAL_TEMPLATE = [
    "¡Hola @{usuario}! 👋 Estas son las ofertas del día:",
    "{productos}",
    "",
    "Todas juntas: {link_ofertas}",
].join("\n");

export const DEFAULT_PUBLIC_REPLY = "¡Listo @{usuario}! Te mandamos el link por mensaje directo 📩";

/** ¿El comentario tiene la palabra? Sin importar mayúsculas, tildes ni signos ("¡Comprar!" sí, "comprarlo" no). */
export function containsKeyword(text: string | null | undefined, keyword: string): boolean {
    const target = normalizeSearch(keyword);
    if (!text || !target) return false;
    return normalizeSearch(text).split(/\s+/).includes(target);
}

const byteLength = (text: string) => Buffer.byteLength(text, "utf8");

function render(template: string, values: Record<string, string>): string {
    // Sin usuario (por ejemplo, si Meta no lo informó) se saca la mención: "¡Hola @{usuario}!" → "¡Hola!"
    const base = values.usuario ? template : template.replace(/\s*@?\{usuario\}/g, "");
    return base
        .replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? values[key] : match))
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

/** Corta al límite de bytes sin partir un carácter. */
function clampBytes(text: string, max: number): string {
    if (byteLength(text) <= max) return text;
    let out = "";
    for (const char of text) {
        if (byteLength(out + char + "…") > max) break;
        out += char;
    }
    return `${out}…`;
}

/** Producto del DM con su link (corto: lib/instagram/shortLinks.ts) */
export interface DmProduct {
    name: string;
    link: string;
}

/** Texto del DM para un post de un producto. */
export function buildProductDm(template: string, product: DmProduct, username: string): string {
    const text = render(template, { usuario: username, nombre: product.name, link: product.link });
    return clampBytes(text, MAX_DM_BYTES);
}

/**
 * Texto del DM para el carrusel de las ofertas del día: un renglón con link por producto. Si no
 * entra en el límite de Meta, se sacan productos del final (el link a todas las ofertas queda).
 */
export function buildDailyDealDm(
    template: string,
    products: DmProduct[],
    dealsLink: string,
    username: string,
): string {
    const lines = products.map((p) => `• ${p.name}: ${p.link}`);
    const build = (rows: string[]) =>
        render(template, {
            usuario: username,
            productos: rows.join("\n"),
            cantidad: String(products.length),
            link_ofertas: dealsLink,
        });
    let text = build(lines);
    while (byteLength(text) > MAX_DM_BYTES && lines.length > 0) {
        lines.pop();
        text = build(lines);
    }
    return clampBytes(text, MAX_DM_BYTES);
}

export function buildPublicReply(template: string, username: string): string {
    const text = render(template, { usuario: username });
    return text.length > MAX_PUBLIC_REPLY_LENGTH ? `${text.slice(0, MAX_PUBLIC_REPLY_LENGTH - 1)}…` : text;
}

export interface CommentEvent {
    // Cuenta de Instagram dueña del post (la de la tienda)
    accountId: string;
    commentId: string;
    text: string;
    fromId: string | null;
    username: string;
    mediaId: string | null;
    // Si es respuesta a otro comentario
    parentId: string | null;
}

const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

/**
 * Comentarios nuevos de un aviso del webhook de Meta (campo "comments"). Con el inicio de sesión
 * unificado el id viene en value.comment_id; con otros inicios de sesión, en value.id.
 */
export function parseCommentEvents(payload: unknown): CommentEvent[] {
    const body = payload as { object?: string; entry?: unknown } | null;
    if (body?.object !== "instagram" || !Array.isArray(body.entry)) return [];

    const events: CommentEvent[] = [];
    for (const entry of body.entry as { id?: unknown; changes?: unknown }[]) {
        if (!entry || !Array.isArray(entry.changes)) continue;
        for (const change of entry.changes as { field?: string; value?: Record<string, unknown> }[]) {
            if (change?.field !== "comments" || !change.value) continue;
            const value = change.value;
            const from = (value.from ?? {}) as { id?: unknown; username?: unknown };
            const media = (value.media ?? {}) as { id?: unknown };
            const commentId = str(value.comment_id) || str(value.id);
            if (!commentId) continue;
            events.push({
                accountId: str(entry.id),
                commentId,
                text: str(value.text),
                fromId: str(from.id) || null,
                username: str(from.username),
                mediaId: str(media.id) || null,
                parentId: str(value.parent_id) || null,
            });
        }
    }
    return events;
}

/** Respuesta a una historia, por DM (aviso del campo "messages" con reply_to.story) */
export interface StoryReplyEvent {
    accountId: string;
    // Id del mensaje (único: sirve para no responder dos veces)
    messageId: string;
    fromId: string;
    text: string;
    storyId: string;
}

/**
 * Respuestas a historias de un aviso del webhook (campo "messages"). Se ignoran los mensajes que
 * manda la propia cuenta (is_echo) y los que no responden una historia.
 */
export function parseStoryReplyEvents(payload: unknown): StoryReplyEvent[] {
    const body = payload as { object?: string; entry?: unknown } | null;
    if (body?.object !== "instagram" || !Array.isArray(body.entry)) return [];

    const events: StoryReplyEvent[] = [];
    for (const entry of body.entry as { id?: unknown; messaging?: unknown }[]) {
        if (!entry || !Array.isArray(entry.messaging)) continue;
        for (const item of entry.messaging as {
            sender?: { id?: unknown };
            message?: { mid?: unknown; text?: unknown; is_echo?: unknown; reply_to?: { story?: { id?: unknown } } };
        }[]) {
            const message = item?.message;
            if (!message || message.is_echo) continue;
            const storyId = str(message.reply_to?.story?.id);
            const messageId = str(message.mid);
            const fromId = str(item.sender?.id);
            if (!storyId || !messageId || !fromId) continue;
            events.push({ accountId: str(entry.id), messageId, fromId, text: str(message.text), storyId });
        }
    }
    return events;
}

/** Firma de Meta (X-Hub-Signature-256: "sha256=<hex>"): HMAC-SHA256 del cuerpo crudo con el App Secret. */
export function isValidMetaSignature(rawBody: string, header: string | null, appSecret: string): boolean {
    if (!header?.startsWith("sha256=") || !appSecret) return false;
    const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
    const received = Buffer.from(header.slice("sha256=".length), "hex");
    return received.length === expected.length && timingSafeEqual(received, expected);
}
