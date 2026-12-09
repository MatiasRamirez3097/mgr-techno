/**
 * Código de seguimiento de un envío y link a la web del correo.
 * Las URLs son plantillas editables en /admin/settings con `{codigo}` donde va
 * el código: si el correo cambia su web, se corrige sin tocar el código.
 */

export const TRACKING_CODE_PLACEHOLDER = "{codigo}";
export const TRACKING_CODE_MAX_LENGTH = 60;

// Métodos de envío con seguimiento en la web de un correo. Cadetería y retiro no tienen.
export const TRACKABLE_SHIPPING_METHODS = ["andreani", "andreani_branch", "viacargo"] as const;
export type TrackableShippingMethod = (typeof TRACKABLE_SHIPPING_METHODS)[number];

export interface TrackingUrlTemplates {
    andreaniTrackingUrl: string;
    viacargoTrackingUrl: string;
}

// Valores por defecto: verificar con un envío real y corregir desde la configuración si hace falta
export const DEFAULT_TRACKING_URL_TEMPLATES: TrackingUrlTemplates = {
    andreaniTrackingUrl: "https://www.andreani.com/envio/{codigo}",
    viacargoTrackingUrl: "https://viacargo.com.ar/tracking/{codigo}",
};

const TEMPLATE_KEY: Record<TrackableShippingMethod, keyof TrackingUrlTemplates> = {
    andreani: "andreaniTrackingUrl",
    andreani_branch: "andreaniTrackingUrl",
    viacargo: "viacargoTrackingUrl",
};

export const isTrackableShippingMethod = (method?: string | null): method is TrackableShippingMethod =>
    TRACKABLE_SHIPPING_METHODS.includes(method as TrackableShippingMethod);

/** Saca espacios (suelen venir al copiar de la etiqueta). Vacío → null (sin código). */
export function normalizeTrackingCode(code: unknown): string | null {
    if (typeof code !== "string") return null;
    const clean = code.replace(/\s+/g, "");
    return clean ? clean : null;
}

/** Error para el admin si el código no es válido; null si está bien. */
export function validateTrackingCode(code: string): string | null {
    if (code.length > TRACKING_CODE_MAX_LENGTH) {
        return `El código de seguimiento no puede superar ${TRACKING_CODE_MAX_LENGTH} caracteres`;
    }
    if (!/^[A-Za-z0-9-]+$/.test(code)) {
        return "El código de seguimiento sólo puede tener letras, números y guiones";
    }
    return null;
}

/** Link de seguimiento en la web del correo elegido; null si no hay código o el envío no tiene seguimiento. */
export function buildTrackingUrl(
    method: string | null | undefined,
    code: string | null | undefined,
    templates: TrackingUrlTemplates = DEFAULT_TRACKING_URL_TEMPLATES,
): string | null {
    if (!code || !isTrackableShippingMethod(method)) return null;
    const template = templates[TEMPLATE_KEY[method]];
    if (!template?.includes(TRACKING_CODE_PLACEHOLDER)) return null;
    return template.replaceAll(TRACKING_CODE_PLACEHOLDER, encodeURIComponent(code));
}
