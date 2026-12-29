import { Schema, model, models } from "mongoose";
import { normalizeSerial } from "@/lib/inventory/serial";

export const InventoryItemSchema = new Schema(
    {
        productId: {
            type: Schema.Types.ObjectId,
            ref: "Product",
            index: true,
            required: true,
        },
        // Único por producto (índice compuesto sobre serialNormalized, más abajo): fabricantes
        // distintos pueden repetir seriales cortos.
        serialNumber: {
            type: String,
            validate: {
                validator: async function (value: string | undefined) {
                    // Si el producto requiere serial, debe tenerlo
                    const product = await model("Product").findById(
                        this.productId,
                    );
                    if (product?.hasSerialNumber && !value) {
                        return false;
                    }
                    return true;
                },
                message:
                    "serialNumber es requerido para productos que lo necesitan",
            },
        },

        // Mayúsculas, sin espacios ni símbolos (lib/inventory/serial.ts): para comparar y buscar
        serialNormalized: {
            type: String,
            default: undefined,
        },

        // ========================================
        // PRODUCTOS NO SERIALIZADOS (1 doc = lote)
        // ========================================
        quantity: {
            type: Number,
            min: 0,
            // Solo se usa si NO es serializado
        },

        remainingQuantity: {
            type: Number,
            min: 0,
        },

        status: {
            type: String,
            // rma: unidad vendida que está en el local por un caso de garantía (RmaCase)
            // returned_to_supplier: el proveedor se la quedó (la cambió por otra o dio nota de crédito)
            enum: ["available", "reserved", "sold", "defective", "rma", "returned_to_supplier"],
            default: "available",
            index: true,
        },

        purchaseId: {
            type: Schema.Types.ObjectId,
            ref: "Purchase",
            required: false,
        },

        saleId: {
            type: Schema.Types.ObjectId,
            ref: "Order",
            required: false,
            index: true,
        },

        location: {
            type: String,
            default: "main",
        },

        defectDescription: {
            type: String,
        },

        // Costo de compra en pesos, sin IVA (las compras en USD se convierten al recibirlas)
        unitCost: {
            type: Number,
            min: 0,
        },
        // El mismo costo tal como se pagó. Sin costCurrency: cargado antes de guardar la moneda (pesos)
        costCurrency: { type: String, enum: ["ARS", "USD", null], default: null },
        originalUnitCost: { type: Number, min: 0, default: null },
        costExchangeRate: { type: Number, min: 0, default: null },
        // Lotes sumados por conteo: compra de la que se copió el costo (no entraron con ella)
        costPurchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", default: null },
    },
    { timestamps: true },
);

InventoryItemSchema.index({ productId: 1, status: 1 });
InventoryItemSchema.index(
    { productId: 1, serialNormalized: 1 },
    { unique: true, partialFilterExpression: { serialNormalized: { $type: "string" } } },
);
// Búsqueda por serial sin saber el producto (exacta o por prefijo)
InventoryItemSchema.index(
    { serialNormalized: 1 },
    { partialFilterExpression: { serialNormalized: { $type: "string" } } },
);

InventoryItemSchema.pre("validate", function () {
    if (this.serialNumber) {
        this.serialNumber = this.serialNumber.trim();
        this.serialNormalized = normalizeSerial(this.serialNumber) || undefined;
    }
});
// VALIDACIONES
/*InventoryItemSchema.pre("save", async function (next) {
    const product = await model("Product").findById(this.productId);

    if (!product) {
        throw new Error("Producto no encontrado");
    }

    // PRODUCTO SERIALIZADO: debe tener serial, NO debe tener quantity
    if (product.isSerialized) {
        if (!this.serialNumber) {
            throw new Error("Este producto requiere número de serie");
        }
        if (this.quantity) {
            throw new Error(
                "Productos serializados no usan quantity (es 1 unidad)",
            );
        }
    }

    // PRODUCTO NO SERIALIZADO: debe tener quantity, NO debe tener serial
    if (!product.isSerialized) {
        if (this.serialNumber) {
            throw new Error("Este producto no usa números de serie");
        }
        if (!this.quantity || this.quantity < 1) {
            throw new Error(
                "Debe especificar quantity para productos no serializados",
            );
        }
    }

    // Calcular garantía solo para serializados
    if (
        product.isSerialized &&
        product.warrantyMonths &&
        this.purchaseDate &&
        !this.warrantyExpirationDate
    ) {
        const expiration = new Date(this.purchaseDate);
        expiration.setMonth(expiration.getMonth() + product.warrantyMonths);
        this.warrantyExpirationDate = expiration;
    }

    next();
});*/

// Marcar como vendido
InventoryItemSchema.methods.markAsSold = function (saleId: string) {
    this.status = "sold";
    this.saleId = saleId;
    return this.save();
};

// Reservar item
InventoryItemSchema.methods.reserve = function () {
    this.status = "reserved";
    return this.save();
};

InventoryItemSchema.index({
    productId: 1,
    status: 1,
    createdAt: 1,
});

export const InventoryItemModel =
    models.InventoryItem || model("InventoryItem", InventoryItemSchema);
