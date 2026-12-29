import { describe, expect, it } from "vitest";
import { replacementCost } from "@/lib/inventory/lotCost";
import { convertQuoteItems } from "@/lib/quotes/currency";
import { pickDefaultCostOption } from "@/lib/quotes/costOptions";
import { mapQuoteItemsToOrderItems } from "@/lib/quotes/mapQuoteItemsToOrderItems";
import { refreshQuoteItemCost } from "@/lib/quotes/priceAlerts";
import { assertQuoteRate, convertQuoteSchema } from "@/lib/validators/quoteCurrencySchema";
import type { QuoteItemDTO } from "@/types/shared/quote";

const item: QuoteItemDTO = {
    origin: "internal",
    productId: "p1",
    name: "SSD",
    quantity: 2,
    costPrice: 120000,
    unitPrice: 165500,
    taxRate: 10.5,
    discount: 16550,
    subtotal: 314450,
};

describe("convertQuoteItems", () => {
    it("pasa precios y descuentos a dólares sin tocar el costo", () => {
        const [usd] = convertQuoteItems([item], "ARS", "USD", 1655);
        expect(usd).toMatchObject({ unitPrice: 100, discount: 10, subtotal: 190, costPrice: 120000 });
    });

    it("de dólares a pesos, y el pedido da el mismo total", () => {
        const [usd] = convertQuoteItems([item], "ARS", "USD", 1655);
        expect(convertQuoteItems([usd], "USD", "ARS", 1655)[0]).toMatchObject({ unitPrice: 165500, subtotal: 314450 });
        const [line] = mapQuoteItemsToOrderItems([usd], 1655);
        expect(line.unitPrice * line.quantity).toBe(314450);
    });

    it("convierte los componentes de una PC armada", () => {
        const pc: QuoteItemDTO = {
            ...item,
            isCustomPc: true,
            components: [{ origin: "internal", name: "GPU", quantity: 1, costPrice: 1000, unitPrice: 331000 }],
        };
        const [usd] = convertQuoteItems([pc], "ARS", "USD", 1655);
        expect(usd.components![0]).toMatchObject({ unitPrice: 200, costPrice: 1000 });
    });

    it("exige una cotización real", () => {
        expect(() => convertQuoteItems([item], "ARS", "USD", 1)).toThrow();
        expect(() => assertQuoteRate({ currency: "USD", exchangeRate: 1 })).toThrow();
        expect(() => assertQuoteRate({ currency: "ARS", exchangeRate: 1 })).not.toThrow();
        expect(convertQuoteSchema.safeParse({ exchangeRate: 1 }).success).toBe(false);
        expect(convertQuoteSchema.safeParse({}).success).toBe(true);
    });
});

describe("actualizar costo en un presupuesto en dólares", () => {
    const line: QuoteItemDTO = {
        ...item,
        origin: "distributor",
        distributor: "invid",
        distributorSku: "A1",
        costPriceUsd: 300,
        costExchangeRate: 1000,
        costPrice: 300000,
        unitPrice: 390,
        discount: 0,
    };
    const ctx = (usd: number, usdRate: number) => ({ prices: { "invid:A1": usd }, usdRate });

    it("la suba del dólar no cambia el precio en dólares", () => {
        const updated = refreshQuoteItemCost(line, ctx(300, 1100), "USD");
        expect(updated).toMatchObject({ unitPrice: 390, costPrice: 330000 });
    });

    it("la suba del costo en dólares mantiene el margen", () => {
        expect(refreshQuoteItemCost(line, ctx(330, 1100), "USD").unitPrice).toBe(429);
    });
});

describe("costo de reposición", () => {
    it("usa el dólar de hoy sólo si se pagó en dólares", () => {
        expect(replacementCost({ unitCost: 150000, costCurrency: "USD", originalUnitCost: 100 }, 1655)).toBe(165500);
        expect(replacementCost({ unitCost: 150000, costCurrency: "ARS", originalUnitCost: 150000 }, 1655)).toBeNull();
        expect(replacementCost({ unitCost: 150000 }, 1655)).toBeNull();
    });

    it("nunca se elige solo", () => {
        const option = { source: "stock_replacement", cost: 10, inStock: true, stockLabel: null };
        expect(pickDefaultCostOption([option])).toBeNull();
    });
});
