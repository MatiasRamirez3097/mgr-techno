export const CURRENCIES = ["ARS", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const roundMoney = (n: number) => Math.round(n * 100) / 100;

/** Pasa un monto a pesos. En dólares la cotización es obligatoria: sin ella es un error, no 1. */
export function toArs(amount: number, currency: Currency, usdRate: number | null | undefined): number {
    if (currency !== "USD") return amount;
    if (!usdRate || usdRate <= 1) throw new Error("Falta la cotización del dólar para convertir a pesos");
    return roundMoney(amount * usdRate);
}

/** Pasa un monto en pesos a otra moneda. Igual que toArs, exige una cotización real. */
export function fromArs(amount: number, currency: Currency, usdRate: number | null | undefined): number {
    if (currency !== "USD") return amount;
    if (!usdRate || usdRate <= 1) throw new Error("Falta la cotización del dólar para convertir a dólares");
    return roundMoney(amount / usdRate);
}

/** "$ 1.234,50" o "US$ 1.234,50". */
export function formatMoney(amount: number, currency: Currency = "ARS"): string {
    return new Intl.NumberFormat("es-AR", { style: "currency", currency }).format(amount || 0);
}
