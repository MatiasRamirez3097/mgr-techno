import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import {
    canTransition,
    formatRmaNumber,
    getNextRmaStatuses,
    normalizeDocument,
    normalizeRmaNumber,
    rmaAgeDays,
    suggestedUnitDestination,
} from "@/lib/rma/rma";
import { mapRmaCaseToPublicDTO, type RmaCaseDoc } from "@/lib/mappers/rmaMapper";
import { computePaymentStatus } from "@/services/orders/recalculateOrderPaymentStatus";
import { SOLD_ORDER_MATCH } from "@/services/inventory/getSalesByProduct";
import { storeRmaRequestSchema, updateRmaStatusSchema } from "@/lib/validators/rmaSchema";

describe("flujo de estados", () => {
    it("una solicitud se acepta, se recibe o se cancela", () => {
        expect(getNextRmaStatuses("requested")).toEqual(["open", "received", "cancelled"]);
    });

    it("no se salta la recepción ni se reabre un caso terminado", () => {
        expect(canTransition("open", "resolved")).toBe(false);
        expect(canTransition("received", "resolved")).toBe(true);
        expect(canTransition("closed", "open")).toBe(false);
        expect(canTransition("resolved", "cancelled")).toBe(false);
    });
});

describe("resolución", () => {
    it("sugiere el destino de la unidad", () => {
        expect(suggestedUnitDestination("repaired")).toBe("customer");
        expect(suggestedUnitDestination("rejected")).toBe("customer");
        expect(suggestedUnitDestination("replaced")).toBe("defective");
        expect(suggestedUnitDestination("refunded")).toBe("defective");
    });

    it("resolver exige elegir la resolución", () => {
        expect(updateRmaStatusSchema.safeParse({ status: "resolved" }).success).toBe(false);
        expect(updateRmaStatusSchema.safeParse({ status: "resolved", resolution: "repaired" }).success).toBe(true);
        expect(updateRmaStatusSchema.safeParse({ status: "received" }).success).toBe(true);
    });
});

describe("helpers", () => {
    it("numera y normaliza", () => {
        expect(formatRmaNumber(7)).toBe("RMA-0007");
        expect(formatRmaNumber(12345)).toBe("RMA-12345");
        expect(normalizeDocument("20-12.345.678-9 ")).toBe("20123456789");
    });

    it("cuenta los días hasta hoy o hasta el cierre", () => {
        const created = new Date("2026-01-01T10:00:00Z");
        expect(rmaAgeDays(created, null, new Date("2026-01-04T09:00:00Z"))).toBe(2);
        expect(rmaAgeDays(created, new Date("2026-01-02T10:00:00Z"), new Date("2026-03-01"))).toBe(1);
    });
});

describe("vista pública", () => {
    it("muestra estados y notas públicas, nunca las internas", () => {
        const doc: RmaCaseDoc = {
            _id: new Types.ObjectId(),
            number: "RMA-0001",
            status: "diagnosing",
            origin: "store",
            customer: { name: "Cliente", email: "x@y.com", document: "123" },
            productName: "SSD",
            serialNumber: "S1",
            issue: "No enciende",
            createdAt: new Date("2026-01-01"),
            events: [
                { _id: new Types.ObjectId(), type: "status", status: "requested", at: new Date("2026-01-01") },
                { _id: new Types.ObjectId(), type: "note", text: "interno", public: false, at: new Date("2026-01-02") },
                { _id: new Types.ObjectId(), type: "note", text: "Ya lo estamos probando", public: true, at: new Date("2026-01-03") },
                { _id: new Types.ObjectId(), type: "status", status: "diagnosing", text: "nota privada", at: new Date("2026-01-03") },
            ],
        };
        const dto = mapRmaCaseToPublicDTO(doc);
        expect(dto.statusLabel).toBe("En revisión técnica");
        expect(dto.events.map((e) => e.text)).toEqual(["", "Ya lo estamos probando", ""]);
        expect(JSON.stringify(dto)).not.toContain("interno");
        expect(JSON.stringify(dto)).not.toContain("x@y.com");
    });
});

describe("tienda", () => {
    const base = {
        name: "Juan Pérez",
        document: "30123456",
        email: "juan@example.com",
        phone: "3415555555",
        issue: "No enciende desde ayer, probé con otra fuente",
    };

    it("pide pedido, serial o producto", () => {
        expect(storeRmaRequestSchema.safeParse(base).success).toBe(false);
        expect(storeRmaRequestSchema.safeParse({ ...base, orderRef: "A1B2C3" }).success).toBe(true);
        expect(storeRmaRequestSchema.safeParse({ ...base, productName: "SSD 1TB" }).success).toBe(true);
    });

    it("rechaza la trampa para bots completa", () => {
        expect(storeRmaRequestSchema.safeParse({ ...base, orderRef: "A1", website: "http://x" }).success).toBe(false);
    });

    it("entiende el número de caso como lo escriba el cliente", () => {
        expect(normalizeRmaNumber("rma-12")).toBe("RMA-0012");
        expect(normalizeRmaNumber(" 0012 ")).toBe("RMA-0012");
        expect(normalizeRmaNumber("RMA-0012")).toBe("RMA-0012");
        expect(normalizeRmaNumber("RMA-12345")).toBe("RMA-12345");
    });
});

describe("reemplazo sin cargo", () => {
    it("un pedido de $0 queda pagado (se puede asignar inventario)", () => {
        expect(computePaymentStatus(0, 0)).toBe("paid");
        expect(computePaymentStatus(1000, 0)).toBe("pending");
    });

    it("no cuenta como venta en la rotación de stock", () => {
        const sold = SOLD_ORDER_MATCH.$or;
        expect(sold.some((c) => (c as { source?: string }).source === "rma")).toBe(false);
        expect(sold.every((c) => "source" in c)).toBe(true);
    });
});
