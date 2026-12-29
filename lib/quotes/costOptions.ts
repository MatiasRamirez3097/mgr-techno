import { DISTRIBUTOR_LABELS, toDistributorKey } from "@/lib/distributors/productLinks";
import type { QuoteComponentDTO, QuoteItemDTO } from "@/types/shared/quote";

// De dónde sale el costo de una línea de producto propio: el stock (lote más viejo, FIFO)
// o un distribuidor vinculado (elit, newbytes, invid, air, pcmodd)
export const STOCK_COST_SOURCE = "stock";
// El mismo lote, si se pagó en dólares, a la cotización de hoy: lo que saldría reponerlo
export const STOCK_REPLACEMENT_COST_SOURCE = "stock_replacement";
// El costo se cargó a mano (no se reemplaza por el sugerido)
export const MANUAL_COST_SOURCE = "manual";

export interface QuoteCostOption {
    source: string;
    // ARS con IVA, igual que los costos de los distribuidores
    cost: number;
    inStock: boolean;
    // Stock propio: unidades disponibles; distribuidor: stock informado
    stockLabel: string | null;
}

export function costSourceLabel(source: string | undefined | null): string {
    if (!source) return "";
    if (source === STOCK_COST_SOURCE) return "Stock propio";
    if (source === STOCK_REPLACEMENT_COST_SOURCE) return "Stock propio a dólar de hoy";
    if (source === MANUAL_COST_SOURCE) return "A mano";
    const key = toDistributorKey(source);
    return key ? DISTRIBUTOR_LABELS[key] : source;
}

/**
 * Costo que se usa por defecto: el del stock propio si hay unidades, si no el distribuidor
 * más barato con stock. Sin ninguno de los dos no se elige nada (el costo queda "si existe").
 */
export function pickDefaultCostOption(options: QuoteCostOption[]): QuoteCostOption | null {
    const stock = options.find((o) => o.source === STOCK_COST_SOURCE && o.cost > 0);
    if (stock) return stock;
    let best: QuoteCostOption | null = null;
    for (const o of options) {
        if (o.source === STOCK_COST_SOURCE || o.source === STOCK_REPLACEMENT_COST_SOURCE) continue;
        if (!o.inStock || !(o.cost > 0)) continue;
        if (!best || o.cost < best.cost) best = o;
    }
    return best;
}

/** Margen sobre el costo, como en la revisión de precios: (precio − costo) / costo. */
export function marginOnCost(price: number, cost: number | undefined | null): number | null {
    const c = Number(cost) || 0;
    if (c <= 0) return null;
    return ((Number(price) || 0) - c) / c;
}

/**
 * Margen de una línea del presupuesto: precio cobrado (con descuento, en pesos) contra el
 * costo de todas las unidades. Los presupuestos en dólares se pasan a pesos con su cotización.
 */
export function quoteLineMargin(input: {
    unitPrice: number;
    quantity: number;
    discount?: number;
    costPrice?: number;
    exchangeRate?: number;
}): number | null {
    const quantity = Math.max(1, Number(input.quantity) || 1);
    const rate = input.exchangeRate && input.exchangeRate > 0 ? input.exchangeRate : 1;
    const charged = Math.max(0, (Number(input.unitPrice) || 0) * quantity - (Number(input.discount) || 0)) * rate;
    return marginOnCost(charged, (Number(input.costPrice) || 0) * quantity);
}

export function formatMargin(margin: number): string {
    return `${(margin * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;
}

type CostLine = Pick<QuoteComponentDTO, "origin" | "productId" | "costPrice" | "costSource">;

// Producto propio sin origen elegido ni costo cargado: se le sugiere el costo por defecto
function withDefaultCost<T extends CostLine>(line: T, options: Record<string, QuoteCostOption[]>): T {
    if (line.origin !== "internal" || !line.productId || line.costSource || Number(line.costPrice) > 0) {
        return line;
    }
    const option = pickDefaultCostOption(options[line.productId] ?? []);
    return option ? { ...line, costPrice: option.cost, costSource: option.source } : line;
}

/**
 * Completa el costo por defecto de los productos propios (líneas y componentes de PC Armada)
 * que todavía no lo tienen. Devuelve los mismos ítems si no cambia nada.
 */
export function applyDefaultCosts(
    items: QuoteItemDTO[],
    options: Record<string, QuoteCostOption[]>,
): QuoteItemDTO[] {
    let changed = false;
    const next = items.map((item) => {
        if (item.isCustomPc) {
            const components = (item.components ?? []).map((c) => withDefaultCost(c, options));
            if (components.some((c, i) => c !== item.components?.[i])) {
                changed = true;
                return { ...item, components };
            }
            return item;
        }
        const updated = withDefaultCost(item, options);
        if (updated !== item) changed = true;
        return updated;
    });
    return changed ? next : items;
}

/** IDs de productos propios del presupuesto (líneas y componentes), para pedir sus costos. */
export function getInternalProductIds(items: QuoteItemDTO[]): string[] {
    const ids = new Set<string>();
    for (const item of items) {
        const lines: CostLine[] = item.isCustomPc ? item.components ?? [] : [item];
        for (const line of lines) {
            if (line.origin === "internal" && line.productId) ids.add(line.productId);
        }
    }
    return [...ids].sort();
}
