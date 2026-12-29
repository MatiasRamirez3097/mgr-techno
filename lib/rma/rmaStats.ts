import { toArs, type Currency } from "@/lib/money/money";
/** Cálculos puros de las estadísticas de garantías (services/rma/getRmaStats.ts). */

export const RMA_STATS_PERIODS = [3, 6, 12, 24] as const;
export const DEFAULT_RMA_STATS_MONTHS = 12;

export function parseStatsMonths(value: unknown): number {
    const n = Number(value);
    return (RMA_STATS_PERIODS as readonly number[]).includes(n) ? n : DEFAULT_RMA_STATS_MONTHS;
}

export function median(values: number[]): number | null {
    if (values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function average(values: number[]): number | null {
    if (values.length === 0) return null;
    return values.reduce((a, b) => a + b, 0) / values.length;
}

export const daysBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 86_400_000;

export interface RateRow {
    key: string;
    name: string;
    cases: number;
    // Unidades vendidas (producto/marca) o compradas (proveedor) en el período
    base: number;
    // cases / base; null si no hay base (no se puede calcular)
    rate: number | null;
}

/**
 * Tasa de falla por grupo. Ordena por casos y después por tasa; los grupos sin casos no
 * aparecen. Con una base menor a los casos (unidades vendidas antes del período) la tasa
 * se calcula igual: es una aproximación, no un seguimiento por unidad.
 */
export function buildRateRows(
    cases: Map<string, number>,
    base: Map<string, number>,
    names: Map<string, string>,
    limit = 15,
): RateRow[] {
    return [...cases.entries()]
        .filter(([, n]) => n > 0)
        .map(([key, n]) => {
            const b = base.get(key) ?? 0;
            return { key, name: names.get(key) ?? "Sin dato", cases: n, base: b, rate: b > 0 ? n / b : null };
        })
        .sort((a, b) => b.cases - a.cases || (b.rate ?? -1) - (a.rate ?? -1))
        .slice(0, limit);
}

export function countBy<T>(items: T[], key: (item: T) => string | null | undefined): Map<string, number> {
    const map = new Map<string, number>();
    for (const item of items) {
        const k = key(item);
        if (!k) continue;
        map.set(k, (map.get(k) ?? 0) + 1);
    }
    return map;
}

/** Notas de crédito de proveedores, en pesos. Las que son en USD, a la cotización con la que se registraron. */
export function sumSupplierCredits(
    shipments: {
        outcome?: string | null;
        creditAmount?: number | null;
        creditCurrency?: Currency;
        creditExchangeRate?: number | null;
    }[],
): number {
    return shipments
        .filter((s) => s.outcome === "credit" && s.creditAmount)
        .reduce((sum, s) => sum + toArs(s.creditAmount!, s.creditCurrency ?? "ARS", s.creditExchangeRate), 0);
}
