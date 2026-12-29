import { model, models, Schema } from "mongoose";

interface Product {
    regularPrice: number;
    salePrice?: number | null;
}

export const ProductSchema = new Schema(
    {
        name: { type: String, required: true },
        slug: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },
        type: {
            type: String,
            enum: ["simple", "bundle"],
            default: "simple",
            index: true,
        },
        taxRate: { type: Number },
        effectivePrice: { type: Number, required: true, index: true },
        regularPrice: { type: Number, required: true },
        salePrice: {
            type: Number,
            default: null,
            validate: {
                validator: function (this: Product, value: number | null) {
                    if (value == null) return true;
                    return value < this.regularPrice;
                },
                message: "salePrice debe ser menor que regularPrice",
            },
        },
        image: { type: String },
        images: [{ type: String }],
        hasSerialNumber: { type: Boolean, required: true, default: false },
        // Garantía al cliente en meses; null = la de la configuración (StoreSettings.defaultWarrantyMonths)
        warrantyMonths: { type: Number, default: null, min: 0, max: 120 },
        manageStock: {
            type: Boolean,
            default: true,
        },

        shortDescription: { type: String },
        description: { type: String },
        weight: { type: Number },
        dimensions: {
            length: { type: Number },
            width: { type: Number },
            height: { type: Number },
        },
        categories: [
            {
                type: Schema.Types.ObjectId,
                ref: "Category",
            },
        ],
        featured: { type: Boolean, default: false },
        status: {
            type: String,
            enum: ["draft", "pending_review", "publish", "private"],
            default: "draft",
        },
        sku: { type: String },
        mpn: { type: String },
        gtin: { type: String },
        availableStock: {
            type: Number,
            default: 0,
            index: true,
        },
        reservedStock: {
            type: Number,
            default: 0,
            index: true,
        },
        totalStock: {
            type: Number,
            default: 0,
            index: true,
        },
        isAvailable: {
            type: Boolean,
            required: true,
            index: true,
        },
        bundleItemsCount: {
            type: Number,
            default: 0,
        },
        bundleItems: [
            {
                productId: {
                    type: Schema.Types.ObjectId,
                    ref: "Product",
                    required: true,
                },
                quantity: {
                    type: Number,
                    required: true,
                    min: 1,
                },
                _id: false,
            },
        ],
        brand: {
            type: Schema.Types.ObjectId,

            ref: "Brand",
        },

        hasFreeShipping: {
            type: Boolean,
            default: false,
            index: true, // Útil si luego querés hacer un filtro de "Ver solo productos con envío gratis"
        },
        // Promo "3 cuotas sin interés al precio de contado": con Mercado Pago se
        // cobra sin recargo. Sin fecha de fin, sigue vigente hasta apagarla.
        installmentPromo: { type: Boolean, default: false, index: true },
        installmentPromoEndsAt: { type: Date, default: null },

        shippingSize: {
            type: String,
            enum: ["small", "standard", "bulky"],
            default: "standard",
            description:
                "Define el volumen del producto para calcular recargos si se mezcla con envíos gratis.",
        },

        isOutlet: {
            type: Boolean,
            default: false,
            index: true, // Clave para excluir rápido en las consultas del Feed XML
        },

        // Última vez que la tarea de revisión de datos (en la nube de Claude) lo investigó;
        // sin valor, está en la cola. "Revisar de nuevo" lo borra.
        dataReviewedAt: { type: Date, default: null, index: true },

        // Ajuste de precios por dólar (sólo admin; `select: false` para que no salga en la tienda).
        // null = lo que diga su categoría o la configuración general
        dollarAdjust: { type: Boolean, default: null, select: false },
        // Último precio puesto a mano y el dólar de las 17 hs que regía (lib/dollarAdjustment.ts).
        // `rate` se completa después: null = todavía no se buscó
        dollarBase: {
            type: new Schema(
                {
                    regularPrice: { type: Number, required: true },
                    salePrice: { type: Number, default: null },
                    at: { type: Date, required: true },
                    rate: { type: Number, default: null },
                },
                { _id: false },
            ),
            default: undefined,
            select: false,
        },

        attributes: {
            type: [
                {
                    key: { type: String, required: true },
                    label: { type: String, required: true },
                    value: { type: Schema.Types.Mixed, required: true },
                    unit: { type: String, default: "" },
                    _id: false,
                },
            ],
            default: [],
        },
    },
    { timestamps: true },
);

// Todo cambio de precio a mano (formulario, edición rápida, revisión de precios) pasa por save() y
// es el nuevo precio base. Las ofertas del día y el recálculo de combos usan updateOne y no lo
// cambian; el propio ajuste por dólar avisa con $locals.keepDollarBase.
ProductSchema.pre("save", function () {
    if (this.$locals.keepDollarBase) return;
    // El precio normal de un combo es la suma de sus componentes
    const changed = this.isModified("salePrice") || (this.type !== "bundle" && this.isModified("regularPrice"));
    if (!this.isNew && !changed) return;
    this.set("dollarBase", {
        regularPrice: this.regularPrice,
        salePrice: this.salePrice || null,
        at: new Date(),
        rate: null,
    });
});

// Índices para búsqueda
ProductSchema.index({ name: "text", sku: "text" });
// Búsqueda exacta por código escaneado, sin distinguir mayúsculas (ver findProductsByCode)
export const PRODUCT_CODE_COLLATION = { locale: "en", strength: 2 } as const;
ProductSchema.index({ gtin: 1 }, { collation: PRODUCT_CODE_COLLATION, sparse: true });
ProductSchema.index({ sku: 1 }, { collation: PRODUCT_CODE_COLLATION, sparse: true });
ProductSchema.index({ mpn: 1 }, { collation: PRODUCT_CODE_COLLATION, sparse: true });
//ProductSchema.index({ stockStatus: 1, createdAt: -1 });
ProductSchema.index({ "categories.slug": 1 });
ProductSchema.index({ featured: 1 });
ProductSchema.index({ "bundleItems.productId": 1 });
ProductSchema.index({ "attributes.key": 1, "attributes.value": 1 });
ProductSchema.index({ status: 1, isAvailable: 1, categories: 1, createdAt: -1 });

export const ProductModel = models.Product || model("Product", ProductSchema);
