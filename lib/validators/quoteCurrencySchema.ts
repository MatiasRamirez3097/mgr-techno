import { z } from "zod";
import { hasValidUsdRate } from "@/lib/purchases/usdRate";

export const QUOTE_RATE_REQUIRED_MESSAGE =
    "Cargá la cotización del dólar: un presupuesto en USD no puede quedar con cotización 1";

/** Lanza si un presupuesto en dólares no tiene cotización real. */
export function assertQuoteRate(quote: { currency?: "ARS" | "USD"; exchangeRate?: number | null }) {
    if (!hasValidUsdRate(quote)) throw new Error(QUOTE_RATE_REQUIRED_MESSAGE);
}

// Cotización con la que se pasa a pesos un presupuesto en USD (sin valor = la de hoy)
export const convertQuoteSchema = z.object({
    exchangeRate: z.number({ error: "Cotización inválida" }).gt(1, "Cotización inválida").optional(),
});
