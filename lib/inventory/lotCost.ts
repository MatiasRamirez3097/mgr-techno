import { toArs, type Currency } from "@/lib/money/money";

/** Costo de un lote o unidad: en pesos (histórico, sin IVA) y tal como se pagó. */
export interface LotCost {
    unitCost?: number | null;
    costCurrency?: Currency | null;
    originalUnitCost?: number | null;
    costExchangeRate?: number | null;
}

// Para .select(): van siempre juntos
export const LOT_COST_FIELDS = "unitCost costCurrency originalUnitCost costExchangeRate";

/** Costo de lo que entra por una compra. Lanza si la compra es en USD y no tiene cotización. */
export function buildLotCost(
    unitCost: number,
    purchase: { currency?: Currency | null; exchangeRate?: number | null },
) {
    const currency = purchase.currency ?? "ARS";
    return {
        unitCost: toArs(unitCost, currency, purchase.exchangeRate),
        costCurrency: currency,
        originalUnitCost: unitCost,
        costExchangeRate: currency === "USD" ? purchase.exchangeRate! : null,
    };
}

/**
 * Lo que costaría hoy en pesos (sin IVA) lo que se pagó en dólares. null si se compró en pesos: no
 * se sabe a cuánto está.
 */
export function replacementCost(lot: LotCost, usdRate: number | null | undefined): number | null {
    if (lot.costCurrency !== "USD" || !lot.originalUnitCost || !usdRate || usdRate <= 1) return null;
    return toArs(lot.originalUnitCost, "USD", usdRate);
}

/** Los campos de costo de un lote, para una unidad que sale de él o lo reemplaza. */
export function copyLotCost(lot: LotCost | null | undefined) {
    if (lot?.unitCost == null) return {};
    return {
        unitCost: lot.unitCost,
        costCurrency: lot.costCurrency ?? null,
        originalUnitCost: lot.originalUnitCost ?? null,
        costExchangeRate: lot.costExchangeRate ?? null,
    };
}
