import { Schema, model, models } from "mongoose";
import { SERIAL_EVENT_TYPES } from "@/lib/inventory/serial";

/**
 * Historial de una unidad con número de serie: cada ingreso, asignación a un pedido,
 * reversión o corrección queda registrado acá. `InventoryItem` sólo tiene el estado actual
 * (por ejemplo, al revertir una asignación se borra `saleId`), así que la trazabilidad
 * sale de esta colección.
 */
const SerialEventSchema = new Schema(
    {
        inventoryItemId: { type: Schema.Types.ObjectId, ref: "InventoryItem", required: true },
        productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
        // Snapshot del serial al momento del evento (puede corregirse después)
        serialNumber: { type: String, required: true },
        type: { type: String, enum: SERIAL_EVENT_TYPES, required: true },
        orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
        purchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", default: null },
        rmaId: { type: Schema.Types.ObjectId, ref: "RmaCase", default: null },
        actor: { type: String, default: "" },
        note: { type: String, default: "" },
        at: { type: Date, required: true, default: () => new Date() },
        // Reconstruido a partir de datos previos al historial (fecha aproximada)
        reconstructed: { type: Boolean, default: false },
    },
    { timestamps: false, collection: "serial_events" },
);

SerialEventSchema.index({ inventoryItemId: 1, at: 1 });
SerialEventSchema.index({ orderId: 1 }, { partialFilterExpression: { orderId: { $type: "objectId" } } });

export const SerialEventModel = models.SerialEvent || model("SerialEvent", SerialEventSchema);
