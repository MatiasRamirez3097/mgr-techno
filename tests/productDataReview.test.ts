import { describe, expect, it } from "vitest";
import { changedFields, currentProductData, pickChanges, valuesToApply } from "@/lib/productDataReview/fields";
import { productDataProposalSchema } from "@/lib/validators/productDataReviewSchema";

describe("currentProductData", () => {
    it("trata 0 y vacío como sin cargar", () => {
        expect(
            currentProductData({ weight: 0, dimensions: { length: 10, width: 0, height: 5 }, gtin: " ", mpn: null }),
        ).toEqual({ weight: undefined, dimensions: undefined, gtin: undefined, mpn: undefined, brand: undefined });
    });
});

describe("pickChanges", () => {
    const current = {
        weight: 1.2,
        dimensions: { length: 40, width: 30, height: 10 },
        gtin: "4716123315285",
        mpn: "nf-s12b",
        brand: "Noctua",
    };

    it("ignora lo que ya está igual (redondeo, mayúsculas y espacios)", () => {
        expect(
            pickChanges(current, {
                weight: 1.2001,
                dimensions: { length: 40.04, width: 30, height: 10 },
                gtin: "4716123315285",
                mpn: "NF-S12B",
                brand: " noctua ",
            }),
        ).toEqual({});
    });

    it("deja sólo los campos que cambian", () => {
        const proposed = { weight: 1.5, dimensions: { length: 44, width: 34, height: 14 }, mpn: "nf-s12b" };
        expect(changedFields(current, proposed)).toEqual(["weight", "dimensions"]);
        expect(pickChanges(current, proposed)).toEqual({ weight: 1.5, dimensions: { length: 44, width: 34, height: 14 } });
    });

    it("propone lo que no estaba cargado", () => {
        expect(pickChanges({}, { weight: 0.3, brand: "Kingston" })).toEqual({ weight: 0.3, brand: "Kingston" });
    });
});

describe("valuesToApply", () => {
    const proposed = { weight: 2, dimensions: { length: 50, width: 25, height: 45 }, gtin: "1234567890123" };

    it("sin decisiones usa todo lo nuevo (aplicación automática)", () => {
        expect(valuesToApply(proposed)).toEqual(proposed);
    });

    it("conserva lo anterior en los campos marcados keep", () => {
        expect(valuesToApply(proposed, { weight: "keep", gtin: "keep" })).toEqual({
            dimensions: { length: 50, width: 25, height: 45 },
        });
    });
});

describe("productDataProposalSchema", () => {
    const base = { productId: "69dccf93add604d4d3953f73", confidence: "high" as const };

    it("acepta una propuesta sin datos (no se encontró nada)", () => {
        expect(productDataProposalSchema.parse({ ...base, notes: "Sin ficha" })).toMatchObject({ sources: [] });
    });

    it("rechaza medidas en milímetros y GTIN mal formados", () => {
        expect(() => productDataProposalSchema.parse({ ...base, dimensions: { length: 450, width: 200, height: 420 } })).toThrow();
        expect(() => productDataProposalSchema.parse({ ...base, gtin: "12345" })).toThrow();
    });
});
