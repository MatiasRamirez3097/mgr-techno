import { describe, expect, it } from "vitest";
import {
    detectOrderIssues,
    detectProductStockIssues,
    findAllocationGaps,
    orderHoldsReservation,
    orderUnitsByProduct,
    type IrregularityOrder,
    type IrregularityOrderItem,
} from "@/lib/orders/irregularities";

const NOW = new Date("2026-11-29T15:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

const item = (over: Partial<IrregularityOrderItem> = {}): IrregularityOrderItem => ({
    productId: "p1",
    name: "Mouse",
    quantity: 2,
    subtotal: 24200,
    taxRate: 21,
    bundleComponents: [],
    allocations: [],
    ...over,
});

const order = (over: Partial<IrregularityOrder> = {}): IrregularityOrder => ({
    status: "processing",
    paymentStatus: "paid",
    total: 24200,
    paidAmount: 24200,
    remainingAmount: 0,
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1),
    datePaid: daysAgo(1),
    inventoryAllocatedAt: null,
    items: [item()],
    payments: [],
    vouchers: [{ status: "issued" }],
    ...over,
});

const kinds = (o: IrregularityOrder, lotCost = new Map<string, number>()) =>
    detectOrderIssues(o, { now: NOW, lotCost }).map((i) => i.kind);

describe("detectOrderIssues", () => {
    it("un pedido normal recién pagado no tiene problemas", () => {
        expect(kinds(order())).toEqual([]);
    });

    it("entregado sin inventario asignado", () => {
        expect(kinds(order({ status: "completed" }))).toContain("delivered_unallocated");
    });

    it("pagado sin asignar: espera unos días antes de avisar", () => {
        expect(kinds(order({ datePaid: daysAgo(1) }))).not.toContain("paid_unallocated");
        expect(kinds(order({ datePaid: daysAgo(3) }))).toContain("paid_unallocated");
    });

    it("reembolsado o fallido que sigue tomando stock", () => {
        expect(kinds(order({ status: "refunded" }))).toEqual(["closed_holding_stock"]);
        expect(kinds(order({ status: "failed", inventoryAllocatedAt: daysAgo(1) }))).toEqual(["closed_holding_stock"]);
    });

    it("cancelado no se revisa", () => {
        expect(kinds(order({ status: "cancelled", paymentStatus: "pending", createdAt: daysAgo(60) }))).toEqual([]);
    });

    it("asignación incompleta, también en combos", () => {
        const allocated = daysAgo(1);
        expect(
            kinds(
                order({
                    inventoryAllocatedAt: allocated,
                    items: [item({ allocations: [{ inventoryItemId: "l1", quantity: 1, componentProductId: null }] })],
                }),
            ),
        ).toContain("allocation_incomplete");
        const bundle = item({
            productId: "combo",
            quantity: 1,
            bundleComponents: [
                { productId: "c1", name: "Teclado", totalQuantity: 1 },
                { productId: "c2", name: "Mouse", totalQuantity: 1 },
            ],
            allocations: [
                { inventoryItemId: "l1", quantity: 1, componentProductId: "c1" },
                { inventoryItemId: "l2", quantity: 1, componentProductId: "c2" },
            ],
        });
        expect(findAllocationGaps([bundle])).toEqual([]);
        expect(findAllocationGaps([{ ...bundle, allocations: bundle.allocations.slice(0, 1) }])).toEqual(["Mouse: 0 de 1"]);
    });

    it("vendido bajo costo compara sin IVA y saltea lotes sin costo", () => {
        const allocated = order({
            status: "completed",
            inventoryAllocatedAt: daysAgo(1),
            // 24200 con IVA 21% = 20000 sin IVA
            items: [item({ allocations: [{ inventoryItemId: "l1", quantity: 2, componentProductId: null }] })],
        });
        expect(kinds(allocated, new Map([["l1", 9000]]))).not.toContain("below_cost");
        expect(kinds(allocated, new Map([["l1", 10500]]))).toContain("below_cost");
        expect(kinds(allocated, new Map())).not.toContain("below_cost");
    });

    it("cobros: entregado con saldo y cobrado de más", () => {
        expect(
            kinds(order({ status: "completed", inventoryAllocatedAt: daysAgo(1), paymentStatus: "partial", remainingAmount: 5000 })),
        ).toContain("delivered_unpaid");
        expect(kinds(order({ paidAmount: 30000 }))).toContain("overpaid");
    });

    it("pedidos trabados", () => {
        expect(kinds(order({ status: "pending", paymentStatus: "pending", paidAmount: 0, createdAt: daysAgo(10) }))).toContain(
            "unpaid_stale",
        );
        expect(kinds(order({ status: "pending" }))).toContain("paid_status_pending");
        expect(kinds(order({ datePaid: daysAgo(6), inventoryAllocatedAt: daysAgo(5) }))).toContain("processing_stale");
        expect(
            kinds(order({ status: "ready_for_pickup", inventoryAllocatedAt: daysAgo(20), updatedAt: daysAgo(20) })),
        ).toContain("pickup_stale");
    });

    it("sin comprobante sólo en pedidos recientes entregados y pagados", () => {
        const delivered = { status: "completed", inventoryAllocatedAt: daysAgo(1), vouchers: [] };
        expect(kinds(order(delivered))).toContain("no_voucher");
        expect(kinds(order({ ...delivered, createdAt: daysAgo(200) }))).not.toContain("no_voucher");
        expect(kinds(order({ ...delivered, vouchers: [{ status: "cancelled" }] }))).toContain("no_voucher");
    });

    it("los más graves primero", () => {
        const issues = detectOrderIssues(order({ status: "completed", paidAmount: 30000, vouchers: [] }), {
            now: NOW,
            lotCost: new Map(),
        });
        expect(issues[0].severity).toBe("high");
        expect(issues.at(-1)?.severity).toBe("low");
    });
});

describe("reservas y contadores", () => {
    it("los combos reservan por sus componentes", () => {
        const units = orderUnitsByProduct({
            items: [
                item({ productId: "combo", quantity: 2, bundleComponents: [{ productId: "c1", name: "", totalQuantity: 4 }] }),
                item({ productId: "c1", quantity: 1 }),
            ],
        });
        expect(Object.fromEntries(units)).toEqual({ c1: 5 });
    });

    it("reservan los no cancelados sin inventario asignado", () => {
        expect(orderHoldsReservation({ status: "refunded", inventoryAllocatedAt: null })).toBe(true);
        expect(orderHoldsReservation({ status: "cancelled", inventoryAllocatedAt: null })).toBe(false);
        expect(orderHoldsReservation({ status: "completed", inventoryAllocatedAt: NOW })).toBe(false);
    });

    it("detecta contadores descuadrados", () => {
        expect(detectProductStockIssues({ availableStock: 3, reservedStock: 1, totalStock: 4 }, 1)).toEqual([]);
        const kindsOf = (p: { availableStock: number; reservedStock: number; totalStock: number }, r: number) =>
            detectProductStockIssues(p, r).map((i) => i.kind);
        expect(kindsOf({ availableStock: 3, reservedStock: 2, totalStock: 5 }, 1)).toEqual(["reserved_mismatch"]);
        expect(kindsOf({ availableStock: 3, reservedStock: 1, totalStock: 5 }, 1)).toEqual(["counters_mismatch"]);
        expect(kindsOf({ availableStock: -1, reservedStock: 1, totalStock: 0 }, 1)).toEqual(["negative_stock"]);
    });
});
