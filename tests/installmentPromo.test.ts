import { describe, expect, it } from "vitest";
import {
    formatInstallmentPromoEndsAtInput,
    getMercadoPagoUnitPrice,
    hasActiveInstallmentPromo,
    parseInstallmentPromoEndsAt,
} from "@/lib/pricing";

const now = new Date("2026-12-21T15:00:00-03:00");

describe("hasActiveInstallmentPromo", () => {
    it("apagada no aplica", () => {
        expect(hasActiveInstallmentPromo({ installmentPromo: false }, now)).toBe(false);
        expect(hasActiveInstallmentPromo({}, now)).toBe(false);
    });

    it("sin fecha de fin sigue vigente", () => {
        expect(
            hasActiveInstallmentPromo({ installmentPromo: true, installmentPromoEndsAt: null }, now),
        ).toBe(true);
    });

    it("respeta la fecha de fin", () => {
        const today = parseInstallmentPromoEndsAt("2026-12-21");
        const yesterday = parseInstallmentPromoEndsAt("2026-12-20");
        expect(hasActiveInstallmentPromo({ installmentPromo: true, installmentPromoEndsAt: today }, now)).toBe(true);
        expect(hasActiveInstallmentPromo({ installmentPromo: true, installmentPromoEndsAt: yesterday }, now)).toBe(false);
    });
});

describe("getMercadoPagoUnitPrice", () => {
    it("sin promo aplica el recargo", () => {
        expect(getMercadoPagoUnitPrice(1000, {}, 25, now)).toBe(1250);
    });

    it("con promo vigente cobra el precio de contado (con la oferta ya aplicada)", () => {
        expect(getMercadoPagoUnitPrice(850, { installmentPromo: true }, 25, now)).toBe(850);
    });

    it("carrito mixto: el recargo es por ítem", () => {
        const items = [
            { cash: 85000, promo: { installmentPromo: true } },
            { cash: 10000, promo: { installmentPromo: false } },
        ];
        const total = items.reduce((acc, i) => acc + getMercadoPagoUnitPrice(i.cash, i.promo, 25, now), 0);
        expect(total).toBe(97500);
    });

    it("con la promo vencida vuelve al recargo", () => {
        const promo = { installmentPromo: true, installmentPromoEndsAt: "2026-12-20T23:59:59.999-03:00" };
        expect(getMercadoPagoUnitPrice(1000, promo, 25, now)).toBe(1250);
    });
});

describe("parseInstallmentPromoEndsAt / formatInstallmentPromoEndsAtInput", () => {
    it("toma el final del día en hora argentina", () => {
        const d = parseInstallmentPromoEndsAt("2026-12-31");
        expect(d?.toISOString()).toBe("2027-01-01T02:59:59.999Z");
        expect(formatInstallmentPromoEndsAtInput(d)).toBe("2026-12-31");
    });

    it("vacío o inválido es sin fecha", () => {
        expect(parseInstallmentPromoEndsAt("")).toBeNull();
        expect(parseInstallmentPromoEndsAt(null)).toBeNull();
        expect(parseInstallmentPromoEndsAt("no-es-fecha")).toBeNull();
        expect(formatInstallmentPromoEndsAtInput(null)).toBe("");
    });
});
