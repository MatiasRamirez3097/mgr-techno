import { Schema, model, models } from "mongoose";
import { CURRENCIES } from "@/lib/money/money";
import { RMA_RESOLUTIONS, RMA_STATUSES, RMA_UNIT_DESTINATIONS, SUPPLIER_OUTCOMES } from "@/lib/rma/rma";

/**
 * Caso de garantía (RMA) de un cliente. Puede venir de la tienda (estado "requested") o
 * cargarse desde el panel. Si tiene serial, la unidad queda en estado "rma" mientras está
 * en el local y su historial (SerialEvent) apunta al caso.
 */
const RmaEventSchema = new Schema(
    {
        // status: cambio de estado; note: comentario
        type: { type: String, enum: ["status", "note"], required: true },
        status: { type: String, enum: RMA_STATUSES, default: null },
        text: { type: String, default: "" },
        actor: { type: String, default: "" },
        // Visible para el cliente en la consulta de estado
        public: { type: Boolean, default: false },
        at: { type: Date, default: () => new Date() },
    },
    { _id: true },
);

/** Un envío de la unidad al proveedor y lo que volvió. */
const SupplierShipmentSchema = new Schema(
    {
        supplierId: { type: Schema.Types.ObjectId, ref: "Supplier", default: null },
        supplierName: { type: String, required: true },
        sentAt: { type: Date, required: true },
        reference: { type: String, default: "" },
        // Garantía del proveedor al enviar (null = el proveedor no tiene cargados los meses)
        inWarranty: { type: Boolean, default: null },
        warrantyExpiresAt: { type: Date, default: null },
        inventoryItemId: { type: Schema.Types.ObjectId, ref: "InventoryItem", default: null },
        returnedAt: { type: Date, default: null },
        outcome: { type: String, enum: [...SUPPLIER_OUTCOMES, null], default: null },
        // Nota de crédito: monto en su moneda; en USD, con la cotización del día que se registró
        creditAmount: { type: Number, default: null },
        creditCurrency: { type: String, enum: CURRENCIES, default: "ARS" },
        creditExchangeRate: { type: Number, default: null },
        newInventoryItemId: { type: Schema.Types.ObjectId, ref: "InventoryItem", default: null },
        newSerialNumber: { type: String, default: "" },
        note: { type: String, default: "" },
    },
    { _id: true },
);

const RmaCaseSchema = new Schema(
    {
        number: { type: String, required: true, unique: true },
        status: { type: String, enum: RMA_STATUSES, required: true, index: true },
        origin: { type: String, enum: ["store", "admin"], required: true },

        customer: {
            customerId: { type: Schema.Types.ObjectId, ref: "Customer", default: null },
            name: { type: String, required: true },
            email: { type: String, default: "" },
            phone: { type: String, default: "" },
            document: { type: String, default: "" },
            // Sin puntos ni guiones: para la consulta pública
            documentNormalized: { type: String, default: "" },
        },

        orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
        productId: { type: Schema.Types.ObjectId, ref: "Product", default: null },
        productName: { type: String, required: true },
        inventoryItemId: { type: Schema.Types.ObjectId, ref: "InventoryItem", default: null, index: true },
        serialNumber: { type: String, default: "" },

        issue: { type: String, required: true },
        accessories: { type: String, default: "" },

        // Garantía al cliente al abrir el caso (null = no se pudo calcular: sin pedido)
        inWarranty: { type: Boolean, default: null },
        warrantyExpiresAt: { type: Date, default: null },

        resolution: { type: String, enum: [...RMA_RESOLUTIONS, null], default: null },
        resolutionNote: { type: String, default: "" },
        unitDestination: { type: String, enum: [...RMA_UNIT_DESTINATIONS, null], default: null },
        // Pedido sin cargo con el producto de reemplazo (source "rma")
        replacementOrderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },

        receivedAt: { type: Date, default: null },
        resolvedAt: { type: Date, default: null },
        closedAt: { type: Date, default: null },

        events: { type: [RmaEventSchema], default: [] },
        supplierShipments: { type: [SupplierShipmentSchema], default: [] },
    },
    { timestamps: true, collection: "rma_cases" },
);

RmaCaseSchema.index({ status: 1, createdAt: -1 });
RmaCaseSchema.index({ "customer.documentNormalized": 1 });
RmaCaseSchema.index({ orderId: 1 }, { partialFilterExpression: { orderId: { $type: "objectId" } } });

export const RmaCaseModel = models.RmaCase || model("RmaCase", RmaCaseSchema);
