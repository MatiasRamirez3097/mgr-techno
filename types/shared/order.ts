export type OrderDTO = {
    id: string;
    // rma: reemplazo sin cargo por garantía
    source: "ecommerce" | "admin" | "rma";
    rmaCaseId: string | null;
    customerId: string | null;
    customerEmail: string;
    items: {
        productId: string;
        name: string;
        quantity: number;
        unitPrice: number;
        total: number;
        image?: string;
        slug?: string;
        isBundle?: boolean;
        bundleComponents?: {
            productId: string;
            name: string;
            quantityPerBundle: number;
            totalQuantity: number;
        }[];
        allocations?: {
            inventoryItemId: string;
            quantity: number;
            serialNumber?: string;
            defectDescription?: string;
            componentProductId?: string;
            componentName?: string;
        }[];
    }[];
    status:
        | "pending"
        | "processing"
        | "ready_for_pickup"
        | "shipped"
        | "on_hold"
        | "completed"
        | "cancelled"
        | "refunded"
        | "failed";
    billing: {
        firstName: string;
        lastName: string;
        address: string;
        city: string;
        state: string;
        postcode: string;
        phone: string;
        country: string;
        document: {
            documentType: string;
            number: string;
        };
    };
    shipping: {
        firstName: string;
        lastName: string;
        address: string;
        city: string;
        state: string;
        postcode: string;
        country: string;
    };
    payments: {
        id: string;
        method:
            | "cash"
            | "bank_transfer"
            | "debit_card"
            | "credit_card"
            | "mercadopago"
            | "other";
        status: "pending" | "paid" | "failed" | "refunded";
        amount: number;
        paidAt: string;
    }[];

    paymentStatus: "pending" | "partial" | "paid" | "failed" | "refunded";
    shippingMethod: {
        method: "local_pickup" | "andreani" | "andreani_branch" | "local_shipping" | "viacargo";
        cost: number;
        trackingCode?: string;
        andreaniBranch?: { id: string; name?: string; address?: string };
    };
    shippingLabel: ShippingLabelDTO | null;
    subtotal: number;
    total: number;
    datePaid: string | null;
    notes?: string;
    createdAt: string;
    updatedAt: string;
    inventoryAllocatedAt: string | null;
    vouchers: {
        id: string;
        type:
            | "non_fiscal_receipt"
            | "fiscal_invoice"
            | "credit_note"
            | "debit_note";
        number: string;
        url: string;
        publicId: string;
    }[];
};

export interface ShippingLabelDTO {
    carrier: "andreani";
    // Marcada a mano: hecha por fuera del sistema, sin PDF para descargar
    manual: boolean;
    shipmentNumber: string | null;
    status: string | null;
    destinationType: "home" | "branch";
    branchId: string | null;
    package: { kilos: number; largo: number; ancho: number; alto: number };
    declaredValue: number;
    createdAt: string;
}

export type OrderFilters = {
    search?: string;
    page?: number;
    adminView?: boolean;
    customerId?: string;
    status?: string;
};
