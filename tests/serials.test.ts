import { describe, expect, it } from "vitest";
import { findDuplicateSerials, normalizeSerial } from "@/lib/inventory/serial";
import { createPendingSaleSchema } from "@/lib/validators/pendingSaleSchema";
import { computeWarranty } from "@/lib/inventory/warranty";
import { planNormalization, planReconstructedEvents, type BackfillItem } from "@/lib/inventory/serialBackfill";

describe("normalizeSerial", () => {
    it("pasa a mayúsculas y deja sólo letras y números", () => {
        expect(normalizeSerial(" abc-12 3/x ")).toBe("ABC123X");
        expect(normalizeSerial("sñ.01")).toBe("SN01");
        expect(normalizeSerial(undefined)).toBe("");
    });
});

describe("findDuplicateSerials", () => {
    it("detecta repetidos aunque difieran en formato", () => {
        expect(findDuplicateSerials(["AB-1", "cd2", "ab 1", "", " "])).toEqual(["ab 1"]);
        expect(findDuplicateSerials(["A1", "A2"])).toEqual([]);
    });
});

const item = (over: Partial<BackfillItem>): BackfillItem => ({
    id: "i1",
    productId: "p1",
    serialNumber: "ab-1",
    createdAt: new Date("2026-01-01"),
    ...over,
});

describe("planNormalization", () => {
    it("completa el normalizado y no toca los que ya están bien", () => {
        const { updates, conflicts } = planNormalization([
            item({ id: "a", serialNumber: "ab-1" }),
            item({ id: "b", serialNumber: "CD2", serialNormalized: "CD2" }),
        ]);
        expect(updates).toEqual([{ id: "a", serialNormalized: "AB1" }]);
        expect(conflicts).toEqual([]);
    });

    it("informa repetidos dentro del mismo producto, pero no entre productos", () => {
        const { updates, conflicts } = planNormalization([
            item({ id: "a", serialNumber: "ab-1" }),
            item({ id: "b", serialNumber: "AB1" }),
            item({ id: "c", productId: "p2", serialNumber: "AB1" }),
        ]);
        expect(updates).toEqual([{ id: "c", serialNormalized: "AB1" }]);
        expect(conflicts).toEqual([{ productId: "p1", serialNormalized: "AB1", serials: ["ab-1", "AB1"] }]);
    });
});

describe("planReconstructedEvents", () => {
    const received = new Date("2026-02-01");
    const allocated = new Date("2026-03-01");

    it("reconstruye ingreso y asignación con las fechas de la compra y del pedido", () => {
        const events = planReconstructedEvents(
            [item({ purchaseId: "c1", saleId: "o1" })],
            [],
            new Map([["c1", received]]),
            new Map([["o1", allocated]]),
        );
        expect(events.map((e) => [e.type, e.at, e.purchaseId, e.orderId])).toEqual([
            ["received", received, "c1", null],
            ["allocated", allocated, null, "o1"],
        ]);
    });

    it("usa el alta de la unidad si la compra no tiene fecha y no duplica eventos existentes", () => {
        const events = planReconstructedEvents(
            [item({ purchaseId: "c1", saleId: "o1" })],
            [{ inventoryItemId: "i1", type: "allocated", orderId: "o1" }],
            new Map([["c1", null]]),
            new Map([["o1", allocated]]),
        );
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({ type: "received", at: new Date("2026-01-01") });
    });

    it("no hace nada si ya está todo registrado", () => {
        const events = planReconstructedEvents(
            [item({ saleId: "o1" })],
            [
                { inventoryItemId: "i1", type: "received" },
                { inventoryItemId: "i1", type: "allocated", orderId: "o1" },
            ],
            new Map(),
            new Map([["o1", allocated]]),
        );
        expect(events).toEqual([]);
    });
});

describe("computeWarranty", () => {
    const soldAt = new Date(2026, 0, 31);

    it("usa los meses del producto si los tiene, si no los de la configuración", () => {
        expect(computeWarranty(soldAt, 6, 12, soldAt)).toMatchObject({ months: 6, source: "product" });
        expect(computeWarranty(soldAt, null, 12, soldAt)).toMatchObject({ months: 12, source: "default" });
        expect(computeWarranty(soldAt, 0, 12, soldAt)).toMatchObject({ months: 0, source: "product", active: false });
    });

    it("vence al cumplirse los meses, respetando el fin de mes", () => {
        const w = computeWarranty(soldAt, 1, 12, new Date(2026, 1, 27));
        expect(w.expiresAt).toEqual(new Date(2026, 1, 28));
        expect(w.active).toBe(true);
        expect(w.daysLeft).toBe(1);
        expect(computeWarranty(soldAt, 1, 12, new Date(2026, 1, 28)).active).toBe(false);
    });
});

describe("createPendingSaleSchema (seriales)", () => {
    const base = { productId: "a".repeat(24), quantity: 2 };

    it("los seriales son opcionales", () => {
        expect(createPendingSaleSchema.parse(base).serialNumbers).toEqual([]);
    });

    it("no acepta más seriales que unidades", () => {
        expect(createPendingSaleSchema.safeParse({ ...base, serialNumbers: ["A1", "A2"] }).success).toBe(true);
        expect(createPendingSaleSchema.safeParse({ ...base, serialNumbers: ["A1", "A2", "A3"] }).success).toBe(false);
    });
});
