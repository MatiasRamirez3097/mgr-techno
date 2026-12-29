import { describe, expect, it } from "vitest";
import { evaluateRotation, type RotationLot } from "@/lib/inventory/rotation";
import { sumSupplierCredits } from "@/lib/rma/rmaStats";
import type { RotationSettingsDTO } from "@/types/shared/stockRotation";

const now = new Date("2026-12-29T12:00:00Z");
const settings = {
    rotationSalesWindowDays: 60,
    rotationSlowCoverageDays: 90,
    rotationOldStockDays: 120,
    rotationCheaperReplacementPercent: 5,
    rotationCompetitorPercent: 5,
    rotationRestockEnabled: false,
    rotationRestockCoverageDays: 15,
} as RotationSettingsDTO;

const evaluate = (lots: Omit<RotationLot, "receivedAt">[], replacementCost: number) =>
    evaluateRotation(
        {
            availableStock: lots.reduce((s, l) => s + l.remainingQuantity, 0),
            reservedStock: 0,
            productCreatedAt: null,
            unitsSold: 0,
            lastSaleAt: null,
            lots: lots.map((l) => ({ ...l, receivedAt: now })),
            replacementCost,
            hasDistributorLinks: true,
            referenceDiff: null,
            now,
        },
        settings,
    );

describe("stock a rotar con costos en dólares", () => {
    it("detecta que bajó el costo en dólares aunque haya subido el dólar", () => {
        // USD 100 comprados a 1000; hoy el dólar está a 1500 y se consigue a USD 80
        const m = evaluate([{ remainingQuantity: 2, unitCost: 100000, unitCostToday: 150000 }], 120000);
        expect(m).toMatchObject({ stockCost: 200000, stockCostToday: 300000, averageUnitCost: 100000 });
        expect(m.replacementDiff).toBeCloseTo(-0.2);
        expect(m.reasons).toContain("cheaper_replacement");
    });

    it("lo comprado en pesos queda a su costo histórico", () => {
        const m = evaluate(
            [
                { remainingQuantity: 1, unitCost: 100, unitCostToday: 150 },
                { remainingQuantity: 1, unitCost: 100, unitCostToday: null },
            ],
            200,
        );
        expect(m).toMatchObject({ stockCost: 200, stockCostToday: 250, averageUnitCostToday: 125 });
    });
});

describe("notas de crédito de proveedores", () => {
    it("suma en pesos, incluidas las viejas sin moneda", () => {
        expect(
            sumSupplierCredits([
                { outcome: "credit", creditAmount: 50, creditCurrency: "USD", creditExchangeRate: 1500 },
                { outcome: "credit", creditAmount: 1000 },
                { outcome: "credit", creditAmount: null },
                { outcome: "repaired", creditAmount: 999 },
            ]),
        ).toBe(76000);
    });
});
