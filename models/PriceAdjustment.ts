import { Schema, model, models } from "mongoose";

const PricesSchema = new Schema(
    { regularPrice: { type: Number, required: true }, salePrice: { type: Number, default: null } },
    { _id: false },
);

/** Un ajuste de precios por dólar ya aplicado, con lo necesario para deshacerlo. */
const PriceAdjustmentSchema = new Schema(
    {
        rate: { type: Number, required: true },
        rateDate: { type: String, required: true },
        actor: { type: String, default: "" },
        items: [
            {
                productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
                name: { type: String, required: true },
                before: { type: PricesSchema, required: true },
                after: { type: PricesSchema, required: true },
                // skipped: no se deshizo porque el precio se tocó después
                undo: { type: String, enum: ["done", "skipped", null], default: null },
                _id: false,
            },
        ],
        undoneAt: { type: Date, default: null },
        undoneBy: { type: String, default: "" },
    },
    { timestamps: true },
);

PriceAdjustmentSchema.index({ createdAt: -1 });

export const PriceAdjustmentModel =
    models.PriceAdjustment || model("PriceAdjustment", PriceAdjustmentSchema, "price_adjustments");
