export const USD_RATE_REQUIRED_MESSAGE =
    "Cargá la cotización del dólar: una compra en USD no puede quedar con cotización 1";

/** Una compra en dólares necesita la cotización real; 1 es el valor de las compras en pesos. */
export function hasValidUsdRate(purchase: { currency?: "ARS" | "USD"; exchangeRate?: number }): boolean {
    if (purchase.currency !== "USD") return true;
    return purchase.exchangeRate !== undefined && purchase.exchangeRate > 1;
}
