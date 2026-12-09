/**
 * Cliente de la API de Andreani para órdenes de envío y etiquetas.
 * Credenciales: ANDREANI_USUARIO / ANDREANI_PASSWORD. No loguear el token ni las credenciales.
 */
import { BusinessError } from "@/lib/errors/BusinessError";

export const ANDREANI_API_URL = "https://apis.andreani.com";

// El token dura 24 h; se renueva antes y ante un 401
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

const tokenCache = globalThis as typeof globalThis & {
    andreaniToken?: { value: string; expiresAt: number };
};

async function login(): Promise<string> {
    const usuario = process.env.ANDREANI_USUARIO;
    const password = process.env.ANDREANI_PASSWORD;
    if (!usuario || !password) {
        throw new BusinessError("Faltan las credenciales de Andreani (ANDREANI_USUARIO / ANDREANI_PASSWORD)", 500);
    }

    const params = new URLSearchParams({ usuario, "contraseña": password });
    const res = await fetch(`${ANDREANI_API_URL}/login?${params.toString()}`, { cache: "no-store" });
    if (!res.ok) {
        console.error("Andreani login falló:", res.status);
        throw new BusinessError("No se pudo iniciar sesión en Andreani", 502);
    }
    const data = await res.json().catch(() => ({}));
    const token: string | undefined = data?.token || res.headers.get("x-authorization-token") || undefined;
    if (!token) throw new BusinessError("Andreani no devolvió el token de acceso", 502);

    tokenCache.andreaniToken = { value: token, expiresAt: Date.now() + TOKEN_TTL_MS };
    return token;
}

async function getToken(forceRefresh = false): Promise<string> {
    const cached = tokenCache.andreaniToken;
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) return cached.value;
    return login();
}

/** fetch autenticado; con 401 renueva el token y reintenta una vez. */
async function andreaniFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const send = async (token: string) =>
        fetch(url, {
            ...init,
            cache: "no-store",
            headers: { ...(init.headers || {}), "x-authorization-token": token },
        });

    let res = await send(await getToken());
    if (res.status === 401) res = await send(await getToken(true));
    return res;
}

export interface AndreaniShipmentResult {
    shipmentNumber: string;
    labelUrl: string;
    status: string | null;
}

/**
 * Lee la respuesta del alta. Toma el número de envío del primer bulto y el link de su
 * etiqueta; si no viene el link, usa el endpoint estándar de etiquetas.
 */
interface ShipmentResponse {
    estado?: unknown;
    numeroDeEnvio?: string;
    numeroAndreani?: string;
    bultos?: { numeroDeEnvio?: string; linking?: { meta?: string; contenido?: string }[] }[];
}

export function parseShipmentResponse(data: unknown): AndreaniShipmentResult | null {
    const d = (data || {}) as ShipmentResponse;
    const bulto = Array.isArray(d.bultos) ? d.bultos[0] : undefined;
    const shipmentNumber = String(bulto?.numeroDeEnvio || d.numeroDeEnvio || d.numeroAndreani || "").trim();
    if (!shipmentNumber) return null;

    const links: { meta?: string; contenido?: string }[] = Array.isArray(bulto?.linking) ? bulto.linking : [];
    const labelLink = links.find((l) => /etiqueta/i.test(l.meta || ""))?.contenido;

    return {
        shipmentNumber,
        labelUrl:
            labelLink && isAndreaniUrl(labelLink)
                ? labelLink
                : `${ANDREANI_API_URL}/v2/ordenes-de-envio/${encodeURIComponent(shipmentNumber)}/etiquetas`,
        status: typeof d.estado === "string" ? d.estado : null,
    };
}

// El token sólo se manda a la API de Andreani
export function isAndreaniUrl(url: string): boolean {
    try {
        const u = new URL(url);
        return u.protocol === "https:" && u.hostname === new URL(ANDREANI_API_URL).hostname;
    } catch {
        return false;
    }
}

/** Mensaje de error de Andreani para el admin (suelen venir en `detail`, `title` o `mensaje`). */
type ErrorText = { detail?: string; title?: string; mensaje?: string; message?: string };

function errorMessage(data: unknown): string | null {
    const d = (data || {}) as ErrorText & { errors?: ErrorText[] };
    const msg = d.detail || d.title || d.mensaje || d.message;
    const extra = Array.isArray(d.errors)
        ? d.errors.map((e) => e?.message || e?.mensaje || e?.detail).filter(Boolean).join("; ")
        : "";
    return [msg, extra].filter(Boolean).join(": ") || null;
}

export async function createAndreaniShipment(body: unknown): Promise<AndreaniShipmentResult> {
    const res = await andreaniFetch(`${ANDREANI_API_URL}/v2/ordenes-de-envio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);

    if (!res.ok) {
        console.error("Andreani rechazó la orden de envío:", res.status, errorMessage(data));
        throw new BusinessError(`Andreani rechazó el envío: ${errorMessage(data) || `error ${res.status}`}`, 400);
    }

    const result = parseShipmentResponse(data);
    if (!result) {
        console.error("Respuesta de Andreani sin número de envío. Campos:", Object.keys(data || {}));
        throw new BusinessError("Andreani no devolvió el número de envío", 502);
    }
    return result;
}

/** PDF de la etiqueta. null si Andreani todavía la está generando (el alta es asíncrona). */
export async function fetchAndreaniLabel(labelUrl: string): Promise<ArrayBuffer | null> {
    if (!isAndreaniUrl(labelUrl)) throw new BusinessError("Link de etiqueta inválido", 400);

    const res = await andreaniFetch(labelUrl, { headers: { Accept: "application/pdf" } });
    if (res.status === 404 || res.status === 202) return null;
    if (!res.ok) {
        console.error("Andreani no devolvió la etiqueta:", res.status);
        throw new BusinessError("No se pudo descargar la etiqueta de Andreani", 502);
    }
    const type = res.headers.get("content-type") || "";
    if (!type.includes("pdf")) {
        // Algunas respuestas traen el PDF en base64 dentro de un JSON
        const data = await res.json().catch(() => null);
        const base64 = data?.pdf || data?.etiqueta || data?.contenido;
        if (typeof base64 === "string") return Uint8Array.from(Buffer.from(base64, "base64")).buffer;
        return null;
    }
    return res.arrayBuffer();
}
