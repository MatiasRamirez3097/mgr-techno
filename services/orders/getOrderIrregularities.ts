import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { OrderModel } from "@/models/Order";
import { ProductModel } from "@/models/Product";
import { PendingSaleModel } from "@/models/PendingSale";
import { InventoryItemModel } from "@/models/InventoryItem";
import { CUSTOM_PC_SYSTEM_SLUG } from "@/services/products/ensureCustomPcProduct";
import {
    detectOrderIssues,
    detectProductStockIssues,
    IRREGULARITY_THRESHOLDS,
    orderHoldsReservation,
    orderUnitsByProduct,
    SEVERITY_ORDER,
    type IrregularityOrder,
} from "@/lib/orders/irregularities";
import type {
    OrderIrregularitiesReport,
    OrderWithIssuesDTO,
    ProductStockIssueDTO,
} from "@/types/shared/orderIrregularities";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RESERVING_ORDERS = 10;

type Id = Types.ObjectId;

interface OrderLean {
    _id: Id;
    status: string;
    paymentStatus?: string;
    total?: number;
    paidAmount?: number;
    remainingAmount?: number;
    createdAt: Date;
    updatedAt: Date;
    datePaid?: Date | null;
    inventoryAllocatedAt?: Date | null;
    billing?: { firstName?: string; lastName?: string };
    customerEmail?: string;
    items?: {
        productId: Id;
        name: string;
        quantity: number;
        subtotal?: number;
        taxRate?: number;
        bundleComponents?: { productId: Id; name?: string; totalQuantity: number }[];
        allocations?: { inventoryItemId: Id; quantity: number; componentProductId?: Id | null }[];
    }[];
    payments?: { status?: string; amount?: number; paidAt?: Date | null }[];
    vouchers?: { status?: string }[];
}

function toIrregularityOrder(o: OrderLean): IrregularityOrder {
    return {
        status: o.status,
        paymentStatus: o.paymentStatus ?? "pending",
        total: o.total ?? 0,
        paidAmount: o.paidAmount ?? 0,
        remainingAmount: o.remainingAmount ?? 0,
        createdAt: new Date(o.createdAt),
        updatedAt: new Date(o.updatedAt ?? o.createdAt),
        datePaid: o.datePaid ? new Date(o.datePaid) : null,
        inventoryAllocatedAt: o.inventoryAllocatedAt ? new Date(o.inventoryAllocatedAt) : null,
        items: (o.items ?? []).map((i) => ({
            productId: i.productId.toString(),
            name: i.name,
            quantity: i.quantity,
            subtotal: i.subtotal ?? 0,
            taxRate: i.taxRate ?? 0,
            bundleComponents: (i.bundleComponents ?? []).map((c) => ({
                productId: c.productId.toString(),
                name: c.name ?? "",
                totalQuantity: c.totalQuantity,
            })),
            allocations: (i.allocations ?? []).map((a) => ({
                inventoryItemId: a.inventoryItemId.toString(),
                quantity: a.quantity,
                componentProductId: a.componentProductId ? a.componentProductId.toString() : null,
            })),
        })),
        payments: (o.payments ?? []).map((p) => ({
            status: p.status ?? "paid",
            amount: p.amount ?? 0,
            paidAt: p.paidAt ? new Date(p.paidAt) : null,
        })),
        vouchers: (o.vouchers ?? []).map((v) => ({ status: v.status ?? "issued" })),
    };
}

/**
 * Pedidos y productos con algo que no cierra: inventario sin asignar, stock tomado por pedidos
 * cerrados, cobros que no coinciden, pedidos trabados y contadores de stock descuadrados.
 */
export async function getOrderIrregularities(now = new Date()): Promise<OrderIrregularitiesReport> {
    await connectDB();
    const [ordersRaw, pendingSales] = await Promise.all([
        OrderModel.find(
            {},
            {
                status: 1,
                paymentStatus: 1,
                total: 1,
                paidAmount: 1,
                remainingAmount: 1,
                createdAt: 1,
                updatedAt: 1,
                datePaid: 1,
                inventoryAllocatedAt: 1,
                "billing.firstName": 1,
                "billing.lastName": 1,
                customerEmail: 1,
                "items.productId": 1,
                "items.name": 1,
                "items.quantity": 1,
                "items.subtotal": 1,
                "items.taxRate": 1,
                "items.bundleComponents": 1,
                "items.allocations": 1,
                "payments.status": 1,
                "payments.amount": 1,
                "payments.paidAt": 1,
                "vouchers.status": 1,
            },
        )
            .sort({ createdAt: -1 })
            .lean<OrderLean[]>(),
        PendingSaleModel.aggregate<{ _id: Id; units: number }>([
            { $match: { status: "pending" } },
            { $group: { _id: "$productId", units: { $sum: "$quantity" } } },
        ]),
    ]);

    const orders = ordersRaw.map((raw) => ({ raw, order: toIrregularityOrder(raw) }));

    // Costo de los lotes asignados a pedidos recientes (para "vendido bajo costo")
    const recentCutoff = now.getTime() - IRREGULARITY_THRESHOLDS.recentLookbackDays * DAY_MS;
    const lotIds = new Set<string>();
    for (const { order } of orders) {
        if (!order.inventoryAllocatedAt || order.createdAt.getTime() < recentCutoff) continue;
        for (const item of order.items) item.allocations.forEach((a) => lotIds.add(a.inventoryItemId));
    }
    const lots = lotIds.size
        ? await InventoryItemModel.find({ _id: { $in: [...lotIds] } }, { unitCost: 1 }).lean<
              { _id: Id; unitCost?: number | null }[]
          >()
        : [];
    const lotCost = new Map(lots.filter((l) => l.unitCost != null).map((l) => [l._id.toString(), l.unitCost as number]));

    // Pedidos con problemas
    const withIssues: OrderWithIssuesDTO[] = [];
    for (const { raw, order } of orders) {
        const issues = detectOrderIssues(order, { now, lotCost });
        if (!issues.length) continue;
        const name = [raw.billing?.firstName, raw.billing?.lastName].filter(Boolean).join(" ").trim();
        withIssues.push({
            id: raw._id.toString(),
            customerName: name || raw.customerEmail || "Sin nombre",
            status: order.status,
            paymentStatus: order.paymentStatus,
            total: order.total,
            createdAt: order.createdAt.toISOString(),
            issues,
        });
    }
    // Lo más grave primero; a igual gravedad, lo más viejo primero (lleva más tiempo trabado)
    withIssues.sort(
        (a, b) =>
            SEVERITY_ORDER[a.issues[0].severity] - SEVERITY_ORDER[b.issues[0].severity] ||
            a.createdAt.localeCompare(b.createdAt),
    );

    // Reservado esperado por producto: pedidos sin asignar (no cancelados) + ventas escaneadas
    const expectedReserved = new Map<string, number>();
    const reservingOrders = new Map<string, string[]>();
    for (const { raw, order } of orders) {
        if (!orderHoldsReservation(order)) continue;
        for (const [productId, qty] of orderUnitsByProduct(order)) {
            expectedReserved.set(productId, (expectedReserved.get(productId) ?? 0) + qty);
            const list = reservingOrders.get(productId) ?? [];
            if (list.length < MAX_RESERVING_ORDERS) list.push(raw._id.toString());
            reservingOrders.set(productId, list);
        }
    }
    for (const sale of pendingSales) {
        const id = sale._id.toString();
        expectedReserved.set(id, (expectedReserved.get(id) ?? 0) + sale.units);
    }

    // Productos con algo reservado o que deberían tenerlo, más los de contadores raros.
    // Sin combos (stock virtual), la "PC armada" ni los que no manejan stock.
    const products = await ProductModel.find(
        {
            type: { $ne: "bundle" },
            slug: { $ne: CUSTOM_PC_SYSTEM_SLUG },
            manageStock: { $ne: false },
            $or: [
                { _id: { $in: [...expectedReserved.keys()] } },
                { reservedStock: { $ne: 0 } },
                { availableStock: { $lt: 0 } },
                { totalStock: { $lt: 0 } },
                // available + reserved ≠ total
                { $expr: { $ne: [{ $add: ["$availableStock", "$reservedStock"] }, "$totalStock"] } },
            ],
        },
        { name: 1, sku: 1, availableStock: 1, reservedStock: 1, totalStock: 1 },
    ).lean<{ _id: Id; name: string; sku?: string; availableStock?: number; reservedStock?: number; totalStock?: number }[]>();

    const productIssues: ProductStockIssueDTO[] = [];
    for (const p of products) {
        const id = p._id.toString();
        const counters = {
            availableStock: p.availableStock ?? 0,
            reservedStock: p.reservedStock ?? 0,
            totalStock: p.totalStock ?? 0,
        };
        const expected = expectedReserved.get(id) ?? 0;
        const issues = detectProductStockIssues(counters, expected);
        if (!issues.length) continue;
        productIssues.push({
            productId: id,
            name: p.name,
            sku: p.sku || "",
            ...counters,
            expectedReserved: expected,
            reservingOrderIds: reservingOrders.get(id) ?? [],
            issues,
        });
    }
    productIssues.sort((a, b) => a.name.localeCompare(b.name, "es"));

    const countsByKind: OrderIrregularitiesReport["countsByKind"] = {};
    for (const o of withIssues) for (const i of o.issues) countsByKind[i.kind] = (countsByKind[i.kind] ?? 0) + 1;
    for (const p of productIssues) for (const i of p.issues) countsByKind[i.kind] = (countsByKind[i.kind] ?? 0) + 1;

    return {
        generatedAt: now.toISOString(),
        orders: withIssues,
        products: productIssues,
        countsByKind,
    };
}
