import { describe, expect, it } from "vitest";
import { mapElitProduct } from "@/lib/distributors/elitMapper";
import { mapNewBytesProduct } from "@/lib/distributors/newbytesMapper";
import { buildLinkSnapshotUpdate } from "@/lib/distributors/productLinks";
import { buildPriceAlertDigest } from "@/lib/priceAlertsDigest";
import { suggestPriceFromNetCost } from "@/lib/priceReview";
import { createQuickProductSchema } from "@/lib/validators/productSchema";

describe("costo en dólares de Elit y NewBytes", () => {
    it("lo toman con la cotización del distribuidor", () => {
        expect(mapElitProduct({ id: 1, nombre: "SSD", pvp_ars: 150000, cotizacion: 1500 })).toMatchObject({
            price: 150000,
            priceUsd: 100,
        });
        expect(mapNewBytesProduct({ id: 1, cotizacion: 1500, price: { finalPrice: 100 } })).toMatchObject({
            price: 150000,
            priceUsd: 100,
        });
    });

    it("NewBytes sin cotización: sin precio, no dólares como pesos", () => {
        const product = mapNewBytesProduct({ id: 1, price: { finalPrice: 100 } });
        expect(product.price).toBe(0);
        expect(product).not.toHaveProperty("priceUsd");
    });
});

describe("qué cambió: el producto o el dólar", () => {
    const now = new Date("2026-12-29T10:00:00Z");
    const item = (price: number, priceUsd?: number) => ({ name: "SSD", price, priceUsd, stock: 1, link: null, image: null });

    it("registra la variación en dólares", () => {
        const link = { lastPrice: 150000, lastPriceUsd: 100 };
        const dollar = buildLinkSnapshotUpdate(link, item(165000, 100), now);
        expect(dollar.priceChange).toMatchObject({ change: 0.1, usdChange: 0 });
        expect(dollar.set).toMatchObject({ lastPriceUsd: 100, previousPriceUsd: 100 });
        expect(buildLinkSnapshotUpdate(link, item(165000, 110), now).priceChange?.usdChange).toBeCloseTo(0.1);
    });

    it("sin el costo anterior en dólares no lo inventa", () => {
        expect(buildLinkSnapshotUpdate({ lastPrice: 150000 }, item(165000, 100), now).priceChange?.usdChange).toBeNull();
    });

    it("el aviso resume los que sólo siguieron al dólar", () => {
        const digest = buildPriceAlertDigest({
            newlyBelowMin: [],
            totalBelowMin: 0,
            costChanges: [
                { productName: "SSD", distributor: "Elit", change: 0.1, usdChange: 0.04 },
                { productName: "RAM", distributor: "Invid", change: 0.07, usdChange: 0.07 },
                { productName: "Mouse", distributor: "NewBytes", change: 0.06, usdChange: 0 },
            ],
            reviewUrl: "u",
        });
        expect(digest?.description).toContain("SSD (Elit): +10% (en dólares +4%)");
        expect(digest?.description).toContain("RAM (Invid): +7%\n");
        expect(digest?.description).toContain("• 1 sólo por la cotización del dólar");
        expect(digest?.description).not.toContain("Mouse");
    });
});

describe("precio sugerido en el alta rápida", () => {
    const base = { taxRate: 10.5, targetMarginPercent: 20, roundingStep: 100 };

    it("pasa el costo a pesos y le suma IVA y margen", () => {
        // 100 × 1500 × 1,105 × 1,2 = 198.900
        expect(suggestPriceFromNetCost({ ...base, cost: 100, currency: "USD", exchangeRate: 1500 })).toBe(198900);
        expect(suggestPriceFromNetCost({ ...base, cost: 1000, currency: "ARS" })).toBe(1400);
        expect(suggestPriceFromNetCost({ ...base, cost: 0, currency: "USD", exchangeRate: null })).toBe(0);
    });

    it("en dólares pide cotización, salvo que se cargue el precio de venta", () => {
        const input = { name: "SSD", costPrice: 100, currency: "USD", exchangeRate: 1 };
        expect(createQuickProductSchema.safeParse(input).success).toBe(false);
        expect(createQuickProductSchema.safeParse({ ...input, regularPrice: 200000 }).success).toBe(true);
        expect(createQuickProductSchema.safeParse({ ...input, exchangeRate: 1500 }).success).toBe(true);
    });
});
