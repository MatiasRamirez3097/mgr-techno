import type { Currency } from "@/lib/money/money";
import type { RmaResolution, RmaStatus, RmaUnitDestination, SupplierOutcome } from "@/lib/rma/rma";

export interface RmaSupplierShipmentDTO {
    id: string;
    supplierId: string | null;
    supplierName: string;
    sentAt: string;
    reference: string;
    inWarranty: boolean | null;
    warrantyExpiresAt: string | null;
    returnedAt: string | null;
    outcome: SupplierOutcome | null;
    creditAmount: number | null;
    creditCurrency: Currency;
    // Sólo en USD
    creditExchangeRate: number | null;
    newSerialNumber: string;
    note: string;
}

export interface RmaEventDTO {
    id: string;
    type: "status" | "note";
    status: RmaStatus | null;
    text: string;
    actor: string;
    public: boolean;
    at: string;
}

export interface RmaCaseDTO {
    id: string;
    number: string;
    status: RmaStatus;
    origin: "store" | "admin";
    customer: {
        customerId: string | null;
        name: string;
        email: string;
        phone: string;
        document: string;
    };
    orderId: string | null;
    productId: string | null;
    productName: string;
    inventoryItemId: string | null;
    serialNumber: string;
    issue: string;
    accessories: string;
    inWarranty: boolean | null;
    warrantyExpiresAt: string | null;
    resolution: RmaResolution | null;
    resolutionNote: string;
    unitDestination: RmaUnitDestination | null;
    // Pedido sin cargo con el reemplazo
    replacementOrderId: string | null;
    receivedAt: string | null;
    resolvedAt: string | null;
    closedAt: string | null;
    createdAt: string;
    ageDays: number;
    events: RmaEventDTO[];
    supplierShipments: RmaSupplierShipmentDTO[];
}

/** Lo que ve el cliente en la consulta pública: sin notas internas ni datos de contacto. */
export interface PublicRmaStatusDTO {
    number: string;
    status: RmaStatus;
    statusLabel: string;
    productName: string;
    serialNumber: string;
    createdAt: string;
    resolution: string | null;
    events: { statusLabel: string | null; text: string; at: string }[];
}
