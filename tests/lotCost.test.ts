import { describe, expect, it } from "vitest";
import { buildLotCost, copyLotCost } from "@/lib/inventory/lotCost";
import { formatMoney, toArs } from "@/lib/money/money";
import { isDailyRateReady, isValidRateDate } from "@/lib/money/dailyRate";

describe("toArs", () => {
    it("convierte dólares y redondea a centavos", () => {
        expect(toArs(12.3457, "USD", 1655.5)).toBe(20438.31);
        expect(toArs(150000.1234, "ARS", null)).toBe(150000.1234);
    });

    it("no acepta dólares sin cotización real", () => {
        for (const rate of [null, undefined, 0, 1]) expect(() => toArs(100, "USD", rate)).toThrow();
    });

    it("distingue las monedas al mostrarlas", () => {
        expect(formatMoney(100, "USD")).toContain("US$");
        expect(formatMoney(100)).not.toContain("US$");
    });
});

describe("costo de un lote", () => {
    it("guarda el costo en dólares y su equivalente en pesos", () => {
        expect(buildLotCost(100, { currency: "USD", exchangeRate: 1655 })).toEqual({
            unitCost: 165500,
            costCurrency: "USD",
            originalUnitCost: 100,
            costExchangeRate: 1655,
        });
    });

    it("en pesos no guarda cotización", () => {
        expect(buildLotCost(5000, { currency: "ARS", exchangeRate: 1 })).toMatchObject({
            unitCost: 5000,
            costExchangeRate: null,
        });
        expect(() => buildLotCost(100, { currency: "USD", exchangeRate: 1 })).toThrow();
    });

    it("copia los cuatro datos juntos, y ninguno si no hay costo", () => {
        const cost = buildLotCost(100, { currency: "USD", exchangeRate: 1655 });
        expect(copyLotCost({ ...cost, otro: 1 } as never)).toEqual(cost);
        expect(copyLotCost({ unitCost: 5000 })).toMatchObject({ unitCost: 5000, costCurrency: null });
        expect(copyLotCost(null)).toEqual({});
    });
});

describe("cotización del día (17 hs de Argentina)", () => {
    const at = (time: string) => new Date(`2026-12-29T${time}:00-03:00`);

    it("sólo vale si se consultó después de las 17", () => {
        expect(isDailyRateReady(at("16:05"), at("16:05"))).toBe(false);
        expect(isDailyRateReady(at("16:05"), at("17:05"))).toBe(false);
        expect(isDailyRateReady(at("17:05"), at("17:05"))).toBe(true);
        // 22 h en Argentina ya es el día siguiente en UTC
        expect(isDailyRateReady(at("22:05"), at("22:05"))).toBe(true);
    });

    it("valida la fecha", () => {
        expect(isValidRateDate("2026-12-15")).toBe(true);
        for (const d of ["2026-02-30", "0002-01-01", "15/12/2026", ""]) expect(isValidRateDate(d)).toBe(false);
    });
});
