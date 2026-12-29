import { describe, expect, it } from "vitest";
import { toArsUnitCost } from "@/lib/purchases/usdRate";
import { createPurchaseSchema, updatePurchaseSchema } from "@/lib/validators/purchaseSchema";

const id = "64b000000000000000000001";
const base = {
    supplierId: id,
    items: [{ name: "SSD", productId: id, quantity: 1, unitCost: 50, taxRate: 10.5 }],
};

describe("cotización de compras en dólares", () => {
    it("rechaza una compra en USD sin cotización o con cotización 1", () => {
        expect(createPurchaseSchema.safeParse({ ...base, currency: "USD" }).success).toBe(false);
        expect(createPurchaseSchema.safeParse({ ...base, currency: "USD", exchangeRate: 1 }).success).toBe(false);
        expect(updatePurchaseSchema.safeParse({ currency: "USD", exchangeRate: 1 }).success).toBe(false);
    });

    it("acepta USD con cotización real y pesos con 1", () => {
        expect(createPurchaseSchema.safeParse({ ...base, currency: "USD", exchangeRate: 1655 }).success).toBe(true);
        expect(createPurchaseSchema.safeParse(base).success).toBe(true);
        expect(updatePurchaseSchema.safeParse({ notes: "x" }).success).toBe(true);
    });
});

describe("toArsUnitCost", () => {
    it("convierte las compras en USD y redondea a centavos", () => {
        expect(toArsUnitCost(100, { currency: "USD", exchangeRate: 1655 })).toBe(165500);
        expect(toArsUnitCost(12.3457, { currency: "USD", exchangeRate: 1655.5 })).toBe(20438.31);
    });

    it("no toca las compras en pesos", () => {
        expect(toArsUnitCost(150000.1234, { currency: "ARS", exchangeRate: 1 })).toBe(150000.1234);
        expect(toArsUnitCost(150000, {})).toBe(150000);
    });
});
