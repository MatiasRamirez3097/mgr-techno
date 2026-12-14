import { Schema, model, models } from "mongoose";

// Valores de los campos revisados (ver lib/productDataReview/fields.ts). Peso en kg y medidas en
// cm, de la caja con la que se despacha.
const ValuesSchema = new Schema(
    {
        weight: { type: Number },
        dimensions: {
            type: new Schema(
                { length: { type: Number }, width: { type: Number }, height: { type: Number } },
                { _id: false },
            ),
            default: undefined,
        },
        gtin: { type: String },
        mpn: { type: String },
        brand: { type: String },
    },
    { _id: false },
);

/**
 * Propuesta de la tarea programada que investiga datos de productos (tools/product-data-review).
 * Si la configuración exige aprobación queda `pending` hasta que se elige, campo por campo, si se
 * usa el valor nuevo o se conserva el anterior; si no, se aplica al recibirla (salvo confianza baja).
 */
const ProductDataReviewSchema = new Schema(
    {
        productId: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
        // Snapshot para mostrar aunque el producto cambie de nombre
        productName: { type: String, required: true },
        status: {
            type: String,
            // no_changes: se revisó y lo cargado ya estaba bien (o no se encontró nada)
            enum: ["pending", "applied", "rejected", "no_changes"],
            default: "pending",
            index: true,
        },
        // Sólo los campos que cambian respecto de `previous`
        proposed: { type: ValuesSchema, default: () => ({}) },
        // Lo que tenía el producto al revisarlo
        previous: { type: ValuesSchema, default: () => ({}) },
        // Al resolver: "new" (usar el propuesto) o "keep" (conservar el anterior), por campo
        decisions: { type: Schema.Types.Mixed, default: {} },
        confidence: { type: String, enum: ["high", "medium", "low"], default: "medium" },
        // Cómo se llegó a los valores (ej: "caja no publicada: medidas del gabinete + 4 cm")
        notes: { type: String, default: "" },
        sources: {
            type: [{ url: { type: String, required: true }, note: { type: String, default: "" }, _id: false }],
            default: [],
        },
        autoApplied: { type: Boolean, default: false },
        resolvedBy: { type: String, default: "" },
        resolvedAt: { type: Date, default: null },
    },
    { timestamps: true },
);

ProductDataReviewSchema.index({ status: 1, createdAt: -1 });

export const ProductDataReviewModel =
    models.ProductDataReview || model("ProductDataReview", ProductDataReviewSchema, "product_data_reviews");
