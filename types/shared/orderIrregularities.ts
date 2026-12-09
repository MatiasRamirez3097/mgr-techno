/** Panel de irregularidades: pedidos y stock que no cierran y conviene revisar. */

export type IrregularitySeverity = "high" | "medium" | "low";

export type OrderIssueKind =
    // Despachado o completado y nunca se le asignó inventario: el stock y el costo no se descontaron
    | "delivered_unallocated"
    // Pagado hace días y todavía sin inventario asignado
    | "paid_unallocated"
    // Tiene inventario asignado pero no por todas las unidades
    | "allocation_incomplete"
    // Reembolsado o fallido: el cambio de estado no libera stock, sigue reservado o asignado
    | "closed_holding_stock"
    // Entregado con saldo pendiente
    | "delivered_unpaid"
    // Cobrado más que el total
    | "overpaid"
    // Sin pagar hace días: reserva stock que no se puede vender
    | "unpaid_stale"
    // Pagado pero sigue en "pendiente"
    | "paid_status_pending"
    // En preparación hace días
    | "processing_stale"
    // Listo para retirar hace días
    | "pickup_stale"
    // Vendido por debajo del costo de los lotes asignados
    | "below_cost"
    // Pago cargado como pendiente hace días
    | "payment_pending_stale"
    // Entregado y pagado sin comprobante emitido
    | "no_voucher";

export interface OrderIssue {
    kind: OrderIssueKind;
    severity: IrregularitySeverity;
    detail: string;
}

export interface OrderWithIssuesDTO {
    id: string;
    customerName: string;
    status: string;
    paymentStatus: string;
    total: number;
    createdAt: string;
    issues: OrderIssue[];
}

export type ProductIssueKind =
    // El reservado no coincide con los pedidos sin asignar y las ventas escaneadas pendientes
    | "reserved_mismatch"
    // Disponible + reservado ≠ total
    | "counters_mismatch"
    // Algún contador negativo
    | "negative_stock";

export interface ProductStockIssueDTO {
    productId: string;
    name: string;
    sku: string;
    availableStock: number;
    reservedStock: number;
    totalStock: number;
    // Lo que debería estar reservado según pedidos y ventas escaneadas
    expectedReserved: number;
    // Pedidos que explican la reserva (hasta 10)
    reservingOrderIds: string[];
    issues: { kind: ProductIssueKind; detail: string }[];
}

export interface OrderIrregularitiesReport {
    generatedAt: string;
    orders: OrderWithIssuesDTO[];
    products: ProductStockIssueDTO[];
    countsByKind: Partial<Record<OrderIssueKind | ProductIssueKind, number>>;
}
