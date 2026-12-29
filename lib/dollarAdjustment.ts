import { dailyRateCutoff } from "@/lib/money/dailyRate";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";

/**
 * Ajuste de precios por dólar: cada producto recuerda su precio base (el último puesto a mano) y
 * el dólar de ese momento. El precio ajustado sale siempre del base, así los redondeos no se
 * acumulan. Sin dependencias de DB.
 */

export interface PricePair {
    regularPrice: number;
    salePrice: number | null;
}

export interface DollarBase extends PricePair {
    at: Date;
    // null = todavía no se buscó el dólar de ese momento
    rate: number | null;
}

export interface DollarCategoryNode {
    id: string;
    parentId: string | null;
    dollarAdjust?: boolean | null;
}

/** Si un producto participa: manda el producto, después su categoría (o la superior) y al final el general. */
export function resolveDollarParticipation(
    product: { dollarAdjust?: boolean | null; categoryIds: string[] },
    categories: Map<string, DollarCategoryNode>,
    general: boolean,
): boolean {
    if (typeof product.dollarAdjust === "boolean") return product.dollarAdjust;
    for (const id of product.categoryIds) {
        const visited = new Set<string>();
        let node = categories.get(id);
        while (node && !visited.has(node.id)) {
            visited.add(node.id);
            if (typeof node.dollarAdjust === "boolean") return node.dollarAdjust;
            node = node.parentId ? categories.get(node.parentId) : undefined;
        }
    }
    return general;
}

/** Día (AAAA-MM-DD) de la cotización de las 17 hs que regía en un momento. */
export function dailyRateDateAt(at: Date): string {
    const reference = at >= dailyRateCutoff(at) ? at : new Date(at.getTime() - 24 * 60 * 60 * 1000);
    return todayInStoreTimeZone(reference);
}

/**
 * Precio base × dólar de hoy ÷ dólar base, redondeado hacia arriba al múltiplo configurado. El
 * redondeo nunca lo mueve para el lado contrario: si el dólar bajó, no queda arriba del base.
 */
export function adjustPriceByDollar(base: number, baseRate: number, rate: number, roundingStep: number): number {
    if (rate === baseRate) return base;
    const step = Math.max(1, roundingStep);
    const rounded = Math.ceil((base * rate) / baseRate / step - 1e-9) * step;
    return rate > baseRate ? Math.max(base, rounded) : Math.min(base, rounded);
}

const sale = (v: number | null | undefined) => (v && v > 0 ? v : null);

export const samePrices = (
    a: { regularPrice: number; salePrice?: number | null },
    b: { regularPrice: number; salePrice?: number | null },
) => a.regularPrice === b.regularPrice && sale(a.salePrice) === sale(b.salePrice);

/** Precios ajustados de un producto simple. null = la oferta no quedaría por debajo del precio normal. */
export function adjustSimplePrices(
    current: { regularPrice: number; salePrice?: number | null },
    base: PricePair & { rate: number },
    rate: number,
    roundingStep: number,
): PricePair | null {
    const regularPrice = adjustPriceByDollar(base.regularPrice, base.rate, rate, roundingStep);
    // Sin oferta vigente (o si no estaba en el base, ej: una oferta del día) sólo va el normal
    if (!sale(current.salePrice)) return { regularPrice, salePrice: null };
    if (!sale(base.salePrice)) return null;
    let salePrice = adjustPriceByDollar(base.salePrice!, base.rate, rate, roundingStep);
    // Una rebaja chica puede desaparecer con el redondeo
    if (salePrice >= regularPrice) salePrice = Math.round((base.salePrice! * rate) / base.rate);
    return salePrice < regularPrice ? { regularPrice, salePrice } : null;
}

export const DOLLAR_AUTO_MODES = ["off", "notify", "apply"] as const;

export interface DollarAutomation {
    // off: apagado; notify: avisa por Discord; apply: además aplica las subas
    mode: (typeof DOLLAR_AUTO_MODES)[number];
    // Variación (%) desde la que se ajusta, y a partir de la que se frena y sólo avisa
    minPercent: number;
    maxPercent: number;
}

export const DEFAULT_DOLLAR_AUTOMATION: DollarAutomation = { mode: "off", minPercent: 3, maxPercent: 10 };

/**
 * Qué hace el modo automático con un producto. `rateChange` es lo que se movió el dólar respecto
 * de su precio actual, sin redondeo: así un producto barato no se ajusta de a saltos. Un salto muy
 * grande puede ser un dato erróneo de la fuente, así que no se aplica solo.
 */
export function classifyAutomatic(
    rateChange: number,
    { minPercent, maxPercent }: Pick<DollarAutomation, "minPercent" | "maxPercent">,
): "apply" | "down" | "blocked" | "small" {
    const percent = Math.round(rateChange * 10000) / 100;
    if (Math.abs(percent) < minPercent) return "small";
    if (percent < 0) return "down";
    return percent > maxPercent ? "blocked" : "apply";
}

/** Aviso de Discord del modo automático. null = no hay nada que avisar. */
export function buildDollarDigest(input: {
    rate: number;
    applied: number;
    pending: number;
    errors: { name: string; error: string }[];
    proposedUps: number;
    proposedDowns: number;
    blocked: number;
    maxPercent: number;
    url: string;
}): { title: string; description: string } | null {
    const lines = [
        input.applied > 0 && `✅ Se actualizaron **${input.applied} precio(s)**.`,
        input.pending > 0 && `⏳ Quedan ${input.pending}: siguen en la próxima hora.`,
        input.proposedUps > 0 && `⬆️ ${input.proposedUps} precio(s) para subir.`,
        input.proposedDowns > 0 && `⬇️ ${input.proposedDowns} precio(s) podrían bajar: es sólo una propuesta.`,
        input.blocked > 0 &&
            `🛑 ${input.blocked} precio(s) no se tocaron porque el dólar varió más de ${input.maxPercent}%: revisalos.`,
        input.errors.length > 0 &&
            `⚠️ ${input.errors.length} no se pudieron ajustar:\n${input.errors
                .slice(0, 5)
                .map((e) => `• ${e.name}: ${e.error}`.slice(0, 250))
                .join("\n")}`,
    ].filter(Boolean);
    if (lines.length === 0) return null;
    return {
        title: `Ajuste por dólar ($${input.rate.toLocaleString("es-AR")})`,
        description: `${lines.join("\n")}\n\n[Abrir el ajuste por dólar](${input.url})`,
    };
}

/** Productos por pedido: cada uno recalcula sus combos y el pedido tiene límite de tiempo. */
export const DOLLAR_ADJUSTMENT_BATCH = 100;
