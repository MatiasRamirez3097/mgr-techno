/**
 * Cliente mínimo de la API de Instagram con "Instagram Login" (graph.instagram.com). El token va
 * en el header Authorization y nunca se loguea. Sólo la API oficial de Meta: nada de librerías
 * que simulan la app (ponen en riesgo la cuenta).
 */

const GRAPH_HOST = "https://graph.instagram.com";
// Versión de la API de Graph. Meta mantiene cada versión unos dos años.
export const GRAPH_VERSION = "v23.0";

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
    { method = "GET", params }: { method?: "GET" | "POST"; params?: Record<string, string> } = {},
): Promise<T> {
    const url = new URL(`${GRAPH_HOST}/${GRAPH_VERSION}/${path}`);
    const init: RequestInit = { method, headers: { Authorization: `Bearer ${token}` }, cache: "no-store" };
    if (method === "GET") {
        for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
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

/** Cuenta del token: id y usuario */
export function getInstagramMe(token: string) {
    return request<{ user_id: string; username: string }>("me", token, { params: { fields: "user_id,username" } });
}

/**
 * Renueva un token de larga duración (60 días). Instagram exige que tenga al menos 24 h. Este
 * endpoint no lleva versión y recibe el token como parámetro.
 */
export async function refreshInstagramToken(token: string): Promise<{ accessToken: string; expiresIn: number }> {
    const url = new URL(`${GRAPH_HOST}/refresh_access_token`);
    url.searchParams.set("grant_type", "ig_refresh_token");
    url.searchParams.set("access_token", token);
    const res = await fetch(url, { cache: "no-store" });
    const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number } & GraphErrorBody;
    if (!res.ok || !body.access_token) {
        throw new InstagramApiError(body.error?.message || `Error ${res.status} renovando el token`, body.error?.code ?? null);
    }
    return { accessToken: body.access_token, expiresIn: body.expires_in ?? 60 * 24 * 3600 };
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

export async function getMediaPermalink(token: string, mediaId: string): Promise<string | null> {
    const { permalink } = await request<{ permalink?: string }>(mediaId, token, { params: { fields: "permalink" } });
    return permalink ?? null;
}
