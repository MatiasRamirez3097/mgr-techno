// /models/purchase/PurchaseItem.ts

import { Schema } from "mongoose";

export const PurchaseItemSchema = new Schema(
    {
        productId: {
            type: Schema.Types.ObjectId,
            ref: "Product",
            required: true,
            index: true,
        },
        name: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        receivedQuantity: { type: Number, default: 0, min: 0 },
        unitCost: { type: Number, required: true, min: 0 },
        taxRate: { type: Number, required: true, default: 10.5 },
        // Garantía del proveedor para este ítem, en meses (null = la del proveedor)
        warrantyMonths: { type: Number, default: null, min: 0, max: 120 },
    },
    { _id: false },
);
