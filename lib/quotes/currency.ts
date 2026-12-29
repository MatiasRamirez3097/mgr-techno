import { fromArs, toArs, type Currency } from "@/lib/money/money";
import type { QuoteItemDTO } from "@/types/shared/quote";

// Precios enteros en pesos (como el resto del panel) y con centavos en dólares
function convertPrice(amount: number, to: Currency, usdRate: number): number {
    return to === "USD" ? fromArs(amount, "USD", usdRate) : Math.round(toArs(amount, "USD", usdRate));
}

/**
 * Pasa a otra moneda los precios y descuentos de un presupuesto. Los costos no se tocan: están
 * siempre en pesos, con su costo en dólares al lado si corresponde.
 */
export function convertQuoteItems(
    items: QuoteItemDTO[],
    from: Currency,
    to: Currency,
    usdRate: number,
): QuoteItemDTO[] {
    if (from === to) return items;
    return items.map((item) => {
        const unitPrice = convertPrice(Number(item.unitPrice) || 0, to, usdRate);
        const discount = convertPrice(Number(item.discount) || 0, to, usdRate);
        const quantity = Math.max(1, Number(item.quantity) || 1);
        return {
            ...item,
            unitPrice,
            discount,
            subtotal: Math.max(0, unitPrice * quantity - discount),
            ...(item.components
                ? {
                      components: item.components.map((c) => ({
                          ...c,
                          unitPrice: convertPrice(Number(c.unitPrice) || 0, to, usdRate),
                      })),
                  }
                : {}),
        };
    });
}
