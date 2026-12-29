import type { SerialEventType } from "@/lib/inventory/serial";

export type SerialStatus = "available" | "reserved" | "sold" | "defective" | "rma" | "returned_to_supplier";

export interface SerialSummaryDTO {
    id: string;
    serialNumber: string;
    status: SerialStatus;
    productId: string;
    productName: string;
    orderId: string | null;
    updatedAt: string;
}

export interface SerialEventDTO {
    id: string;
    type: SerialEventType;
    at: string;
    actor: string;
    note: string;
    orderId: string | null;
    purchaseId: string | null;
    rmaId: string | null;
    reconstructed: boolean;
}

export interface SerialTraceDTO {
    id: string;
    serialNumber: string;
    status: SerialStatus;
    defectDescription: string | null;
    unitCost: number | null;
    receivedAt: string;
    product: { id: string; name: string; sku: string | null; image: string | null };
    purchase: {
        id: string;
        supplierName: string;
        receivedAt: string | null;
        documentType: string | null;
        documentNumber: string | null;
        // En pesos y sin IVA, aunque la compra haya sido en dólares
        unitCost: number | null;
        // Si fue en dólares: lo que se pagó, a qué cotización y cuánto sería hoy en pesos
        usdCost: { amount: number; exchangeRate: number | null; today: number | null } | null;
        supplierId: string | null;
        // Garantía del proveedor (null = el proveedor no tiene cargados los meses)
        supplierWarranty: {
            months: number;
            expiresAt: string;
            active: boolean;
            daysLeft: number;
            // item: cargada en el ítem de la compra; supplier: la del proveedor
            source: "item" | "supplier";
        } | null;
    } | null;
    order: {
        id: string;
        createdAt: string;
        status: string;
        source: string;
        total: number;
        customerId: string | null;
        customerName: string;
        customerDocument: string | null;
        customerEmail: string | null;
        customerPhone: string | null;
        invoices: { type: string; number: string; url: string | null }[];
    } | null;
    events: SerialEventDTO[];
    // Garantía al cliente (sólo si se vendió)
    warranty: {
        months: number;
        source: "product" | "default";
        startsAt: string;
        expiresAt: string;
        active: boolean;
        daysLeft: number;
    } | null;
}
