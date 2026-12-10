/**
 * Métricas de Instagram de cada post y embudo propio (comentarios → DMs → clics → ventas).
 * Lógica pura: sin base de datos ni llamadas a Meta.
 */

// Métricas de Insights de un post (o carrusel). "impressions" ya no existe desde la v22: se usa "views".
export const INSIGHT_METRICS = ["reach", "views", "saved", "shares"] as const;
export type InsightMetric = (typeof INSIGHT_METRICS)[number];
// Las historias no tienen "saved": pedirlo hace fallar toda la consulta
export const STORY_INSIGHT_METRICS: readonly InsightMetric[] = ["reach", "views", "shares"];

export interface PostInsights {
    reach: number | null;
    views: number | null;
    saved: number | null;
    shares: number | null;
    likes: number | null;
    comments: number | null;
}

export const EMPTY_INSIGHTS: PostInsights = {
    reach: null,
    views: null,
    saved: null,
    shares: null,
    likes: null,
    comments: null,
};

interface InsightRow {
    name?: unknown;
    values?: { value?: unknown }[];
    total_value?: { value?: unknown };
}

const toCount = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Lee la respuesta de GET /{media-id}/insights ({ data: [{ name, values: [{ value }] }] }). */
export function parseInsights(body: unknown): Partial<Record<InsightMetric, number | null>> {
    const data = (body as { data?: unknown })?.data;
    const out: Partial<Record<InsightMetric, number | null>> = {};
    if (!Array.isArray(data)) return out;
    for (const row of data as InsightRow[]) {
        const name = typeof row?.name === "string" ? row.name : "";
        if (!(INSIGHT_METRICS as readonly string[]).includes(name)) continue;
        out[name as InsightMetric] = toCount(row.total_value?.value) ?? toCount(row.values?.[0]?.value);
    }
    return out;
}

/**
 * ¿Meta rechazó la consulta por falta de permiso? (código 10 o 200-299, o el mensaje lo dice).
 * En ese caso no tiene sentido seguir consultando los demás posts.
 */
export function isPermissionError(code: number | null, message: string): boolean {
    if (code === 10 || (code !== null && code >= 200 && code <= 299)) return true;
    return /permission|permiso/i.test(message);
}

/**
 * Cómo darle un permiso nuevo al token. En la app de Meta el permiso tiene que estar en el caso de uso
 * y también en la configuración del inicio de sesión unificado: si falta en esta última, el token
 * nuevo sale sin el permiso aunque la app lo tenga.
 */
export function permissionHelp(permission: string): string {
    return (
        `Al token le falta el permiso ${permission}. En la app de Meta, agregalo en Casos de uso → ` +
        "API de Instagram → Permisos y funciones, y también en Inicio de sesión con Facebook para " +
        "empresas → Configuraciones (la de la API de Instagram). Después generá un token nuevo en " +
        "Casos de uso → API setup with Unified login → Generar tokens de acceso, aceptá el permiso, " +
        "cargalo en INSTAGRAM_ACCESS_TOKEN y volvé a publicar el sitio."
    );
}

export const PERMISSION_HELP = permissionHelp("instagram_manage_insights");

/** Números de un post para el embudo propio */
export interface FunnelCounts {
    // Comentarios con la palabra
    requests: number;
    // DMs enviados
    dmsSent: number;
    // Personas (DMs) que abrieron al menos un link
    openedBy: number;
    clicks: number;
    orders: number;
    revenue: number;
}

export const EMPTY_FUNNEL: FunnelCounts = { requests: 0, dmsSent: 0, openedBy: 0, clicks: 0, orders: 0, revenue: 0 };

export function sumFunnels(rows: FunnelCounts[]): FunnelCounts {
    return rows.reduce<FunnelCounts>(
        (acc, r) => ({
            requests: acc.requests + r.requests,
            dmsSent: acc.dmsSent + r.dmsSent,
            openedBy: acc.openedBy + r.openedBy,
            clicks: acc.clicks + r.clicks,
            orders: acc.orders + r.orders,
            revenue: acc.revenue + r.revenue,
        }),
        { ...EMPTY_FUNNEL },
    );
}

/** Suma una métrica de Insights de varios posts; null si ninguno la tiene. */
export function sumInsight(rows: PostInsights[], key: keyof PostInsights): number | null {
    let total: number | null = null;
    for (const r of rows) {
        if (r[key] !== null) total = (total ?? 0) + (r[key] as number);
    }
    return total;
}
