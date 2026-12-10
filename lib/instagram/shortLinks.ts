/**
 * Links cortos de los DMs de Instagram (mgrtechno.com.ar/ig/<código>): uno por destino y por DM.
 * `/ig/<código>` cuenta el clic, deja la cookie para atribuir la venta y redirige al producto con
 * las UTM (así la medición propia sigue igual sin que el link del DM sea larguísimo). Lógica pura.
 */
import { randomInt } from "node:crypto";

export const SITE_URL = "https://mgrtechno.com.ar";
export const SHORT_LINK_BASE_PATH = "/ig";
export const DAILY_DEALS_PATH = "/ofertas-del-dia";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export const LINK_CODE_LENGTH = 7;
const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${LINK_CODE_LENGTH}}$`);

// Cookie de atribución: el último link de Instagram que abrió esa persona
export const ATTRIBUTION_COOKIE = "mgr-ig";
export const ATTRIBUTION_DAYS = 30;

export const UTM_PARAMS = { utm_source: "instagram", utm_medium: "dm", utm_campaign: "comentario" } as const;

/** Código aleatorio sin caracteres que se confunden (0/O, 1/l/I). */
export function generateLinkCode(): string {
    let code = "";
    for (let i = 0; i < LINK_CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    return code;
}

export const isValidLinkCode = (code: string | null | undefined): code is string =>
    typeof code === "string" && CODE_PATTERN.test(code);

export const shortLink = (code: string) => `${SITE_URL}${SHORT_LINK_BASE_PATH}/${code}`;

export const productPath = (slug: string) => `/productos/${encodeURIComponent(slug)}`;

/** Ruta a la que redirige el link corto, con las UTM. */
export function linkDestination(targetPath: string): string {
    const query = new URLSearchParams(UTM_PARAMS).toString();
    return `${targetPath}${targetPath.includes("?") ? "&" : "?"}${query}`;
}
