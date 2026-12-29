import { describe, expect, it } from "vitest";
import {
    adjustPriceByDollar,
    adjustSimplePrices,
    dailyRateDateAt,
    resolveDollarParticipation,
    samePrices,
} from "@/lib/dollarAdjustment";
import { ProductModel } from "@/models/Product";

describe("adjustPriceByDollar", () => {
    it("aplica la variación y redondea hacia arriba", () => {
        expect(adjustPriceByDollar(100000, 1500, 1550, 100)).toBe(103400);
        expect(adjustPriceByDollar(100000, 1500, 1500, 100)).toBe(100000);
    });

    it("con el mismo dólar no toca un precio que no es múltiplo", () => {
        expect(adjustPriceByDollar(99990, 1500, 1500, 100)).toBe(99990);
    });

    it("si el dólar baja, el redondeo no lo sube", () => {
        expect(adjustPriceByDollar(99990, 1500, 1499, 100)).toBe(99990);
        expect(adjustPriceByDollar(100000, 1500, 1350, 100)).toBe(90000);
    });

    it("parte siempre del base: ida y vuelta queda igual", () => {
        const base = 99950;
        expect(adjustPriceByDollar(base, 1500, 1623, 100)).toBe(108200);
        expect(adjustPriceByDollar(base, 1500, 1500, 100)).toBe(base);
    });
});

describe("adjustSimplePrices", () => {
    const base = { regularPrice: 100000, salePrice: 90000, rate: 1000 };

    it("ajusta la oferta junto con el precio normal", () => {
        expect(adjustSimplePrices(base, base, 1100, 100)).toEqual({ regularPrice: 110000, salePrice: 99000 });
    });

    it("sin oferta vigente sólo va el normal", () => {
        expect(adjustSimplePrices({ regularPrice: 100000, salePrice: null }, base, 1100, 100)).toEqual({
            regularPrice: 110000,
            salePrice: null,
        });
    });

    it("una rebaja chica no se pierde con el redondeo", () => {
        const small = { regularPrice: 10050, salePrice: 10010, rate: 1000 };
        expect(adjustSimplePrices(small, small, 1001, 100)).toEqual({ regularPrice: 10100, salePrice: 10020 });
    });

    it("una oferta que no está en el base no se ajusta sola", () => {
        expect(adjustSimplePrices(base, { ...base, salePrice: null }, 1100, 100)).toBeNull();
    });
});

describe("qué dólar regía", () => {
    it("antes de las 17 hs, el de ayer", () => {
        expect(dailyRateDateAt(new Date("2026-12-29T16:59:00-03:00"))).toBe("2026-12-28");
        expect(dailyRateDateAt(new Date("2026-12-29T17:00:00-03:00"))).toBe("2026-12-29");
        expect(dailyRateDateAt(new Date("2026-12-29T22:30:00-03:00"))).toBe("2026-12-29");
    });
});

describe("quién participa", () => {
    const categories = new Map([
        ["root", { id: "root", parentId: null, dollarAdjust: true }],
        ["child", { id: "child", parentId: "root", dollarAdjust: null }],
        ["off", { id: "off", parentId: "root", dollarAdjust: false }],
    ]);
    const check = (dollarAdjust: boolean | null, categoryIds: string[], general = false) =>
        resolveDollarParticipation({ dollarAdjust, categoryIds }, categories, general);

    it("manda el producto, después la categoría y al final lo general", () => {
        expect(check(null, ["child"])).toBe(true);
        expect(check(null, ["off"], true)).toBe(false);
        expect(check(false, ["child"], true)).toBe(false);
        expect(check(true, ["off"])).toBe(true);
        expect(check(null, [])).toBe(false);
    });
});

describe("samePrices", () => {
    it("sin oferta es lo mismo null que 0", () => {
        expect(samePrices({ regularPrice: 1, salePrice: 0 }, { regularPrice: 1 })).toBe(true);
        expect(samePrices({ regularPrice: 1, salePrice: 1 }, { regularPrice: 1 })).toBe(false);
    });
});

describe("precio base al guardar un producto", () => {
    // Un producto ya guardado, sin pasar por la base de datos
    const stored = (extra = {}) =>
        ProductModel.hydrate({
            _id: "64b000000000000000000001",
            name: "SSD",
            slug: "ssd",
            type: "simple",
            regularPrice: 100,
            salePrice: null,
            effectivePrice: 100,
            hasSerialNumber: false,
            isAvailable: true,
            ...extra,
        });
    const runHooks = async (doc: ReturnType<typeof stored>) => {
        const { hooks } = (
            ProductModel.schema as unknown as {
                s: { hooks: { execPre: (name: string, doc: unknown, args: unknown[]) => Promise<unknown> } };
            }
        ).s;
        await hooks.execPre("save", doc, []);
        return doc.dollarBase;
    };

    it("un cambio de precio a mano pasa a ser el base", async () => {
        const doc = stored();
        doc.regularPrice = 200;
        expect(await runHooks(doc)).toMatchObject({ regularPrice: 200, salePrice: null, rate: null });
    });

    it("no cambia al editar otra cosa ni al aplicar el ajuste", async () => {
        const renamed = stored();
        renamed.name = "SSD 1TB";
        renamed.regularPrice = 100;
        expect(await runHooks(renamed)).toBeFalsy();

        const adjusted = stored();
        adjusted.regularPrice = 200;
        adjusted.$locals.keepDollarBase = true;
        expect(await runHooks(adjusted)).toBeFalsy();
    });

    it("en un combo sólo cuenta su precio de oferta", async () => {
        const bundle = stored({ type: "bundle", salePrice: 90 });
        bundle.regularPrice = 120;
        expect(await runHooks(bundle)).toBeFalsy();
        bundle.salePrice = 95;
        expect(await runHooks(bundle)).toMatchObject({ salePrice: 95 });
    });
});
