/**
 * Cliente mínimo de la API de Instagram con el "inicio de sesión unificado" de Meta
 * (graph.facebook.com): las apps nuevas ya no pueden usar "Instagram Login" (graph.instagram.com).
 * El token es de un usuario del sistema del portfolio comercial y no vence. Va en el header
 * Authorization y nunca se loguea. Sólo la API oficial de Meta: nada de librerías que simulan la
 * app (ponen en riesgo la cuenta).
 */

const GRAPH_HOST = "https://graph.facebook.com";
// Versión de la API de Graph. Meta mantiene cada versión unos dos años.
export const GRAPH_VERSION = "v27.0";

export class InstagramApiError extends Error {
    readonly code: number | null;
    constructor(message: string, code: number | null = null) {
        super(message);
        this.name = "InstagramApiError";
        this.code = code;
    }
}

interface GraphErrorBody {
    error?: { message?: string; code?: number; error_user_msg?: string };
}

async function request<T>(
    path: string,
    token: string,
    {
        method = "GET",
        params,
        json,
    }: { method?: "GET" | "POST"; params?: Record<string, string>; json?: unknown } = {},
): Promise<T> {
    const url = new URL(`${GRAPH_HOST}/${GRAPH_VERSION}/${path}`);
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    const init: RequestInit = { method, headers, cache: "no-store" };
    if (method === "GET") {
        for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
    } else if (json !== undefined) {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(json);
    } else {
        init.body = new URLSearchParams(params ?? {});
    }
    const res = await fetch(url, init);
    const body = (await res.json().catch(() => ({}))) as T & GraphErrorBody;
    if (!res.ok || body.error) {
        const message = body.error?.error_user_msg || body.error?.message || `Error ${res.status} de Instagram`;
        throw new InstagramApiError(message, body.error?.code ?? null);
    }
    return body;
}

export interface InstagramAccountRef {
    id: string;
    username: string;
}

/**
 * Cuentas de Instagram asignadas al token. Con un token de usuario del sistema, /me devuelve el
 * usuario del sistema y no la cuenta de Instagram: el id para publicar sale de acá.
 */
export async function getAssignedInstagramAccounts(token: string): Promise<InstagramAccountRef[]> {
    const { data } = await request<{ data?: InstagramAccountRef[] }>("me/assigned_instagram_accounts", token, {
        params: { fields: "id,username" },
    });
    return (data ?? []).filter((a) => a?.id);
}

/** Contenedor de una imagen (JPEG con URL pública): suelta con descripción o ítem de un carrusel */
export async function createImageContainer(
    token: string,
    userId: string,
    { imageUrl, caption, carouselItem = false }: { imageUrl: string; caption?: string; carouselItem?: boolean },
): Promise<string> {
    const params: Record<string, string> = { image_url: imageUrl };
    if (carouselItem) params.is_carousel_item = "true";
    else if (caption) params.caption = caption;
    const { id } = await request<{ id: string }>(`${userId}/media`, token, { method: "POST", params });
    return id;
}

/** Contenedor de una historia (JPEG 9:16 con URL pública). La API no permite stickers ni texto aparte. */
export async function createStoryContainer(
    token: string,
    userId: string,
    imageUrl: string,
    caption?: string,
): Promise<string> {
    const { id } = await request<{ id: string }>(`${userId}/media`, token, {
        method: "POST",
        params: { image_url: imageUrl, media_type: "STORIES", ...(caption ? { caption } : {}) },
    });
    return id;
}

/** Contenedor de un carrusel (2 a 10 ítems) */
export async function createCarouselContainer(
    token: string,
    userId: string,
    { children, caption }: { children: string[]; caption: string },
): Promise<string> {
    const { id } = await request<{ id: string }>(`${userId}/media`, token, {
        method: "POST",
        params: { media_type: "CAROUSEL", children: children.join(","), caption },
    });
    return id;
}

export type ContainerStatus = "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED";

export async function getContainerStatus(token: string, containerId: string): Promise<ContainerStatus> {
    const { status_code } = await request<{ status_code: ContainerStatus }>(containerId, token, {
        params: { fields: "status_code" },
    });
    return status_code;
}

/** Espera a que Instagram termine de procesar el contenedor (las imágenes suelen tardar segundos) */
export async function waitForContainer(token: string, containerId: string, timeoutMs = 30_000): Promise<void> {
    const started = Date.now();
    for (;;) {
        const status = await getContainerStatus(token, containerId);
        if (status === "FINISHED" || status === "PUBLISHED") return;
        if (status === "ERROR" || status === "EXPIRED") {
            throw new InstagramApiError(`Instagram no pudo procesar la imagen (${status}).`);
        }
        if (Date.now() - started > timeoutMs) {
            throw new InstagramApiError("Instagram tardó demasiado en procesar la imagen. Probá de nuevo.");
        }
        await new Promise((r) => setTimeout(r, 1500));
    }
}

/** Publica un contenedor listo; devuelve el id de la publicación */
export async function publishContainer(token: string, userId: string, containerId: string): Promise<string> {
    const { id } = await request<{ id: string }>(`${userId}/media_publish`, token, {
        method: "POST",
        params: { creation_id: containerId },
    });
    return id;
}

/**
 * Respuesta privada: un DM a quien comentó, atado a su comentario. Meta permite uno por
 * comentario y dentro de los 7 días; sólo texto (hasta 1000 bytes).
 */
export async function sendPrivateReply(token: string, userId: string, commentId: string, text: string) {
    const { message_id } = await request<{ message_id?: string }>(`${userId}/messages`, token, {
        method: "POST",
        json: { recipient: { comment_id: commentId }, message: { text } },
    });
    return message_id ?? null;
}

/**
 * Mensaje directo a quien le escribió a la cuenta (por ejemplo, respondiendo una historia). Sólo
 * dentro de las 24 h de su mensaje; texto hasta 1000 bytes.
 */
export async function sendDirectMessage(token: string, userId: string, recipientId: string, text: string) {
    const { message_id } = await request<{ message_id?: string }>(`${userId}/messages`, token, {
        method: "POST",
        json: { recipient: { id: recipientId }, message: { text } },
    });
    return message_id ?? null;
}

/** Usuario de Instagram de quien escribió (el aviso de mensajes trae sólo su id) */
export async function getMessagingUsername(token: string, igsid: string): Promise<string> {
    const { username } = await request<{ username?: string }>(igsid, token, { params: { fields: "username" } });
    return username ?? "";
}

/** Respuesta pública a un comentario (queda colgada del comentario de primer nivel). */
export async function replyToComment(token: string, commentId: string, message: string) {
    const { id } = await request<{ id: string }>(`${commentId}/replies`, token, {
        method: "POST",
        params: { message },
    });
    return id;
}

/** Suscribe la cuenta a los avisos del webhook de la app (una vez por cuenta). */
export async function subscribeAccountToWebhook(token: string, userId: string, fields: string[]) {
    const { success } = await request<{ success?: boolean }>(`${userId}/subscribed_apps`, token, {
        method: "POST",
        params: { subscribed_fields: fields.join(",") },
    });
    if (!success) throw new InstagramApiError("Meta no confirmó la suscripción al webhook.");
}

export async function getMediaPermalink(token: string, mediaId: string): Promise<string | null> {
    const { permalink } = await request<{ permalink?: string }>(mediaId, token, { params: { fields: "permalink" } });
    return permalink ?? null;
}

/** Me gusta y comentarios de un post (sólo necesita el permiso básico) */
export async function getMediaCounts(token: string, mediaId: string) {
    const body = await request<{ like_count?: number; comments_count?: number }>(mediaId, token, {
        params: { fields: "like_count,comments_count" },
    });
    return { likes: body.like_count ?? null, comments: body.comments_count ?? null };
}

/** Insights de un post (alcance, vistas, guardados...): necesita el permiso instagram_manage_insights */
export async function getMediaInsights(token: string, mediaId: string, metrics: readonly string[]): Promise<unknown> {
    return request<unknown>(`${mediaId}/insights`, token, { params: { metric: metrics.join(",") } });
}
