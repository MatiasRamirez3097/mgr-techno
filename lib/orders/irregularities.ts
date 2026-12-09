import type {
    IrregularitySeverity,
    OrderIssue,
    OrderIssueKind,
    ProductIssueKind,
} from "@/types/shared/orderIrregularities";

/**
 * Irregularidades en pedidos y stock: funciones puras (sin base de datos), para que el panel y
 * los tests usen la misma regla.
 */

export const IRREGULARITY_THRESHOLDS = {
    // Días desde el pago para esperar la asignación de inventario
    allocateGraceDays: 2,
    // Días sin pagar para avisar que reserva stock
    unpaidStaleDays: 7,
    // Días en preparación
    processingStaleDays: 5,
    // Días listo para retirar
    pickupStaleDays: 14,
    // Días con un pago cargado como pendiente
    pendingPaymentDays: 3,
    // Comprobante faltante y venta bajo costo: sólo pedidos de estos últimos días
    recentLookbackDays: 90,
    // Tolerancia en pesos para diferencias de cobro
    moneyTolerance: 1,
} as const;

export const ORDER_ISSUE_META: Record<OrderIssueKind, { label: string; severity: IrregularitySeverity; hint: string }> =
    {
        delivered_unallocated: {
            label: "Entregado sin inventario",
            severity: "high",
            hint: "Salió del local pero nunca se le asignaron lotes: el stock total y el costo de la venta no se descontaron. Asignalo desde el pedido.",
        },
        allocation_incomplete: {
            label: "Asignación incompleta",
            severity: "high",
            hint: "Tiene inventario asignado, pero no por todas las unidades vendidas.",
        },
        closed_holding_stock: {
            label: "Reembolsado/fallido con stock tomado",
            severity: "high",
            hint: "Pasar a reembolsado o fallido no libera stock (sólo cancelar lo hace). Si la mercadería no salió o volvió, cancelalo.",
        },
        delivered_unpaid: {
            label: "Entregado con saldo",
            severity: "high",
            hint: "Se entregó y todavía falta cobrar parte del total.",
        },
        paid_unallocated: {
            label: "Pagado sin inventario",
            severity: "medium",
            hint: `Pagado hace ${IRREGULARITY_THRESHOLDS.allocateGraceDays} días o más y sin lotes asignados: las unidades siguen como reservadas.`,
        },
        overpaid: {
            label: "Cobrado de más",
            severity: "medium",
            hint: "Los pagos suman más que el total: pago duplicado o total mal cargado.",
        },
        unpaid_stale: {
            label: "Sin pagar hace días",
            severity: "medium",
            hint: `Pendiente o en espera hace ${IRREGULARITY_THRESHOLDS.unpaidStaleDays} días o más: reserva stock que no se puede vender. Si no se va a pagar, cancelalo para liberarlo.`,
        },
        processing_stale: {
            label: "En preparación hace días",
            severity: "medium",
            hint: `Pagado y en preparación hace ${IRREGULARITY_THRESHOLDS.processingStaleDays} días o más: ¿se despachó y faltó cambiar el estado?`,
        },
        below_cost: {
            label: "Vendido bajo costo",
            severity: "medium",
            hint: `El precio sin IVA de algún ítem es menor que el costo de los lotes que se le asignaron (pedidos de los últimos ${IRREGULARITY_THRESHOLDS.recentLookbackDays} días).`,
        },
        paid_status_pending: {
            label: "Pagado y pendiente",
            severity: "low",
            hint: "Está pagado pero sigue en pendiente: debería estar en preparación.",
        },
        pickup_stale: {
            label: "Sin retirar",
            severity: "low",
            hint: `Listo para retirar hace ${IRREGULARITY_THRESHOLDS.pickupStaleDays} días o más.`,
        },
        payment_pending_stale: {
            label: "Pago pendiente viejo",
            severity: "low",
            hint: `Hay un pago cargado como pendiente hace ${IRREGULARITY_THRESHOLDS.pendingPaymentDays} días o más: confirmalo o marcalo como fallido.`,
        },
        no_voucher: {
            label: "Sin comprobante",
            severity: "low",
            hint: `Entregado y pagado sin comprobante emitido (sólo pedidos de los últimos ${IRREGULARITY_THRESHOLDS.recentLookbackDays} días).`,
        },
    };

export const PRODUCT_ISSUE_META: Record<ProductIssueKind, { label: string; hint: string }> = {
    reserved_mismatch: {
        label: "Reservado descuadrado",
        hint: "El reservado del producto no coincide con lo que suman sus pedidos sin inventario asignado y sus ventas escaneadas pendientes.",
    },
    counters_mismatch: {
        label: "Contadores descuadrados",
        hint: "Disponible + reservado debería dar el total.",
    },
    negative_stock: {
        label: "Stock negativo",
        hint: "Algún contador de stock quedó por debajo de cero.",
    },
};

export const SEVERITY_ORDER: Record<IrregularitySeverity, number> = { high: 0, medium: 1, low: 2 };

const DAY_MS = 24 * 60 * 60 * 1000;
const DELIVERED = ["shipped", "completed"];
// Pasar a estos estados no libera stock (sólo "cancelled" lo hace)
const CLOSED_WITHOUT_RELEASE = ["refunded", "failed"];

export interface IrregularityOrderItem {
    productId: string;
    name: string;
    quantity: number;
    subtotal: number;
    taxRate: number;
    bundleComponents: { productId: string; name: string; totalQuantity: number }[];
    allocations: { inventoryItemId: string; quantity: number; componentProductId: string | null }[];
}

export interface IrregularityOrder {
    status: string;
    paymentStatus: string;
    total: number;
    paidAmount: number;
    remainingAmount: number;
    createdAt: Date;
    updatedAt: Date;
    datePaid: Date | null;
    inventoryAllocatedAt: Date | null;
    items: IrregularityOrderItem[];
    payments: { status: string; amount: number; paidAt: Date | null }[];
    vouchers: { status: string }[];
}

const days = (from: Date, now: Date) => Math.floor((now.getTime() - from.getTime()) / DAY_MS);
const money = (n: number) => `$${Math.round(n).toLocaleString("es-AR")}`;
const units = (n: number) => `${n} ${n === 1 ? "unidad" : "unidades"}`;

/** Unidades de cada producto del pedido (los combos cuentan por sus componentes) */
export function orderUnitsByProduct(order: Pick<IrregularityOrder, "items">): Map<string, number> {
    const result = new Map<string, number>();
    const add = (id: string, qty: number) => result.set(id, (result.get(id) ?? 0) + qty);
    for (const item of order.items) {
        if (item.bundleComponents.length) item.bundleComponents.forEach((c) => add(c.productId, c.totalQuantity));
        else add(item.productId, item.quantity);
    }
    return result;
}

/** ¿El pedido tiene stock reservado? Todo lo no cancelado y sin inventario asignado. */
export function orderHoldsReservation(order: Pick<IrregularityOrder, "status" | "inventoryAllocatedAt">): boolean {
    return order.status !== "cancelled" && !order.inventoryAllocatedAt;
}

/** Ítems a los que les faltan (o sobran) unidades asignadas */
export function findAllocationGaps(items: IrregularityOrderItem[]): string[] {
    const gaps: string[] = [];
    for (const item of items) {
        if (item.bundleComponents.length) {
            for (const comp of item.bundleComponents) {
                const assigned = item.allocations
                    .filter((a) => a.componentProductId === comp.productId)
                    .reduce((acc, a) => acc + a.quantity, 0);
                if (assigned !== comp.totalQuantity) {
                    gaps.push(`${comp.name || item.name}: ${assigned} de ${comp.totalQuantity}`);
                }
            }
        } else {
            const assigned = item.allocations.reduce((acc, a) => acc + a.quantity, 0);
            if (assigned !== item.quantity) gaps.push(`${item.name}: ${assigned} de ${item.quantity}`);
        }
    }
    return gaps;
}

/**
 * Ítems vendidos por debajo del costo de lo asignado. El costo del lote es sin IVA y el precio de
 * venta con IVA, así que se compara sin IVA. Si algún lote no tiene costo cargado, el ítem no se
 * evalúa (no se puede saber).
 */
export function findBelowCostItems(
    items: IrregularityOrderItem[],
    lotCost: Map<string, number>,
): { name: string; revenue: number; cost: number }[] {
    const result: { name: string; revenue: number; cost: number }[] = [];
    for (const item of items) {
        if (!item.allocations.length) continue;
        let cost = 0;
        let complete = true;
        for (const a of item.allocations) {
            const unit = lotCost.get(a.inventoryItemId);
            if (unit == null || unit <= 0) {
                complete = false;
                break;
            }
            cost += unit * a.quantity;
        }
        if (!complete) continue;
        const revenue = item.subtotal / (1 + (item.taxRate ?? 0) / 100);
        if (revenue + 0.5 < cost) result.push({ name: item.name, revenue, cost });
    }
    return result;
}

/** Todo lo que no cierra en un pedido, de más grave a menos */
export function detectOrderIssues(
    order: IrregularityOrder,
    { now, lotCost }: { now: Date; lotCost: Map<string, number> },
): OrderIssue[] {
    const t = IRREGULARITY_THRESHOLDS;
    const issues: OrderIssue[] = [];
    const push = (kind: OrderIssueKind, detail: string) =>
        issues.push({ kind, severity: ORDER_ISSUE_META[kind].severity, detail });

    const status = order.status;
    if (status === "cancelled") return issues;

    const paid = order.paymentStatus === "paid";
    const delivered = DELIVERED.includes(status);
    const allocated = Boolean(order.inventoryAllocatedAt);
    const stockUnits = [...orderUnitsByProduct(order).values()].reduce((a, b) => a + b, 0);

    if (CLOSED_WITHOUT_RELEASE.includes(status)) {
        if (stockUnits > 0) {
            const label = status === "refunded" ? "Reembolsado" : "Fallido";
            push(
                "closed_holding_stock",
                allocated
                    ? `${label} con inventario asignado (${units(stockUnits)} descontadas)`
                    : `${label} y sigue reservando ${units(stockUnits)}`,
            );
        }
        return issues;
    }

    if (!allocated && stockUnits > 0) {
        if (delivered) {
            push("delivered_unallocated", `${status === "shipped" ? "Despachado" : "Completado"} sin asignar ${units(stockUnits)}`);
        } else if (paid) {
            const d = days(order.datePaid ?? order.createdAt, now);
            if (d >= t.allocateGraceDays) push("paid_unallocated", `Pagado hace ${d} días, ${units(stockUnits)} sin asignar`);
        }
    }

    if (allocated) {
        const gaps = findAllocationGaps(order.items);
        if (gaps.length) push("allocation_incomplete", gaps.join(" · "));
        const below = findBelowCostItems(order.items, lotCost);
        if (below.length) {
            push(
                "below_cost",
                below.map((b) => `${b.name}: vendido ${money(b.revenue)} s/IVA, costó ${money(b.cost)}`).join(" · "),
            );
        }
    }

    if (delivered && order.remainingAmount > t.moneyTolerance) {
        push("delivered_unpaid", `Falta cobrar ${money(order.remainingAmount)} de ${money(order.total)}`);
    }

    if (order.paidAmount > order.total + t.moneyTolerance) {
        push("overpaid", `Cobrado ${money(order.paidAmount)} sobre un total de ${money(order.total)}`);
    }

    if (!paid && (status === "pending" || status === "on_hold")) {
        const d = days(order.createdAt, now);
        if (d >= t.unpaidStaleDays) {
            const charged = order.paidAmount > 0 ? `, cobrado ${money(order.paidAmount)}` : ", sin pagos";
            const holds = stockUnits ? ` · reserva ${units(stockUnits)}` : "";
            push("unpaid_stale", `Creado hace ${d} días${charged}${holds}`);
        }
    }

    if (paid && status === "pending") push("paid_status_pending", "Pagado y todavía en pendiente");

    if (status === "processing") {
        const d = days(order.datePaid ?? order.updatedAt, now);
        if (d >= t.processingStaleDays) push("processing_stale", `En preparación hace ${d} días`);
    }

    if (status === "ready_for_pickup") {
        const d = days(order.updatedAt, now);
        if (d >= t.pickupStaleDays) push("pickup_stale", `Listo para retirar hace ${d} días`);
    }

    const stalePayments = order.payments.filter(
        (p) => p.status === "pending" && p.paidAt && days(p.paidAt, now) >= t.pendingPaymentDays,
    );
    if (stalePayments.length) {
        const amount = stalePayments.reduce((acc, p) => acc + p.amount, 0);
        const count = stalePayments.length === 1 ? "1 pago pendiente" : `${stalePayments.length} pagos pendientes`;
        push("payment_pending_stale", `${count} por ${money(amount)}`);
    }

    if (
        delivered &&
        paid &&
        days(order.createdAt, now) <= t.recentLookbackDays &&
        !order.vouchers.some((v) => v.status === "issued")
    ) {
        push("no_voucher", "Sin factura ni comprobante emitido");
    }

    return issues.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

/** Problemas de los contadores de stock de un producto */
export function detectProductStockIssues(
    product: { availableStock: number; reservedStock: number; totalStock: number },
    expectedReserved: number,
): { kind: ProductIssueKind; detail: string }[] {
    const { availableStock: available, reservedStock: reserved, totalStock: total } = product;
    const issues: { kind: ProductIssueKind; detail: string }[] = [];
    if (available < 0 || reserved < 0 || total < 0) {
        issues.push({ kind: "negative_stock", detail: `Disponible ${available} · reservado ${reserved} · total ${total}` });
    }
    if (available + reserved !== total) {
        issues.push({
            kind: "counters_mismatch",
            detail: `${available} disponible + ${reserved} reservado = ${available + reserved}, pero el total es ${total}`,
        });
    }
    if (reserved !== expectedReserved) {
        issues.push({
            kind: "reserved_mismatch",
            detail: `Reservado ${reserved}, pero pedidos sin asignar y ventas escaneadas suman ${expectedReserved}`,
        });
    }
    return issues;
}
