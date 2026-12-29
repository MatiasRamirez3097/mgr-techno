export const USD_RATE_REQUIRED_MESSAGE =
    "Cargá la cotización del dólar: una compra en USD no puede quedar con cotización 1";

/** Una compra en dólares necesita la cotización real; 1 es el valor de las compras en pesos. */
export function hasValidUsdRate(purchase: { currency?: "ARS" | "USD"; exchangeRate?: number | null }): boolean {
    if (purchase.currency !== "USD") return true;
    return (purchase.exchangeRate ?? 0) > 1;
}

/** Costo unitario de una compra pasado a pesos, que es como se guarda en el inventario. */
export function toArsUnitCost(
    unitCost: number,
    purchase: { currency?: "ARS" | "USD"; exchangeRate?: number | null },
): number {
    if (purchase.currency !== "USD") return unitCost;
    return Math.round(unitCost * (purchase.exchangeRate ?? 1) * 100) / 100;
}
