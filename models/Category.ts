//import { Schema, model, models } from "mongoose";
import mongoose, { Schema } from "mongoose";
mongoose.models;

export const CategorySchema = new Schema(
    {
        wooId: { type: Number, required: false, sparse: true, index: true },
        name: { type: String, required: true },
        slug: { type: String, required: true, index: true },
        parentId: {
            type: Schema.Types.ObjectId,
            ref: "Category",
            index: true,
        },
        image: { type: String, default: null },
        count: { type: Number, default: 0 },
        menuOrder: { type: Number, default: 999 },
        // Acceso directo en la barra de la tienda (sólo categorías raíz)
        showInNav: { type: Boolean, default: false },
        // Revisión de precios: margen sobre el costo (%). null = hereda de la categoría
        // superior o usa el general. Sólo admin: mapCategoryToDTO no los expone.
        targetMarginPercent: { type: Number, default: null, min: 0, max: 1000 },
        minMarginPercent: { type: Number, default: null, min: 0, max: 1000 },
        // Si sus productos siguen al dólar. null = hereda de la superior o usa lo general. Sólo admin.
        dollarAdjust: { type: Boolean, default: null },
        attributeDefinitions: {
            type: [
                {
                    key: { type: String, required: true },
                    label: { type: String, required: true },
                    type: {
                        type: String,
                        enum: [
                            "select",
                            "multiselect",
                            "number",
                            "boolean",
                            "text",
                        ],
                        default: "select",
                    },
                    options: [{ type: String }],
                    unit: { type: String, default: "" },
                    required: { type: Boolean, default: false },
                    filterable: { type: Boolean, default: true },
                    _id: false,
                },
            ],
            default: [],
        },
        syncedAt: { type: Date, default: Date.now },
    },
    { timestamps: true },
);

export const CategoryModel =
    mongoose.models.Category || mongoose.model("Category", CategorySchema);
