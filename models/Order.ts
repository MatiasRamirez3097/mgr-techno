import { Schema, model, models } from "mongoose";
import { OrderItemSchema } from "./OrderItem";
import { AddressSchema } from "./common/Address";
import { BillingSchema } from "./common/Billing";
import { PaymentSchema } from "./Payment";
import { VoucherSchema } from "./Voucher";

export const OrderSchema = new Schema(
    {
        customerId: {
            type: Schema.Types.ObjectId,
            ref: "Customer",
            index: true,
            required: true,
        },
        customerEmail: { type: String, required: false },
        status: {
            type: String,
            enum: [
                "pending",
                "processing",
                "shipped",
                "ready_for_pickup",
                "on_hold",
                "completed",
                "cancelled",
                "refunded",
                "failed",
            ],
            default: "pending",
            index: true,
        },
        billing: {
            type: BillingSchema,
            required: true,
        },
        shipping: {
            type: AddressSchema,
        },
        items: {
            type: [OrderItemSchema],
            default: [],
        },
        paymentStatus: {
            type: String,
            enum: ["pending", "partial", "paid", "failed", "refunded"],
            default: "pending",
            index: true,
        },
        payments: {
            type: [PaymentSchema],
            default: [],
        },
        shippingMethod: {
            type: {
                method: {
                    type: String,
                    enum: [
                        "local_pickup",
                        "andreani",
                        // Andreani con retiro en la sucursal que elige el cliente (andreaniBranch)
                        "andreani_branch",
                        "local_shipping",
                        "viacargo",
                    ],
                    required: true,
                },

                cost: {
                    type: Number,
                    default: 0,
                },
                // Código de seguimiento del correo; se carga al pasar a "Enviado"
                trackingCode: {
                    type: String,
                    trim: true,
                },
                // Andreani a sucursal: la sucursal donde retira el cliente
                andreaniBranch: {
                    type: {
                        id: { type: String, required: true },
                        name: { type: String },
                        address: { type: String },
                    },
                    required: false,
                },
            },
            required: true,
        },
        // Etiqueta generada con la API del correo (hoy sólo Andreani), o marcada como hecha
        // a mano (manual: true) cuando se hizo por fuera del sistema: sin PDF y quizás sin número
        shippingLabel: {
            type: {
                carrier: { type: String, enum: ["andreani"], required: true },
                manual: { type: Boolean },
                shipmentNumber: { type: String },
                labelUrl: { type: String },
                status: { type: String },
                destinationType: { type: String, enum: ["home", "branch"], required: true },
                branchId: { type: String },
                // Bulto que se declaró (kg y cm)
                package: {
                    kilos: Number,
                    largo: Number,
                    ancho: Number,
                    alto: Number,
                },
                declaredValue: { type: Number },
                createdAt: { type: Date, required: true },
            },
            required: false,
        },
        // Evita generar dos etiquetas si se aprieta dos veces mientras Andreani responde
        shippingLabelLockedAt: { type: Date, required: false },
        // Pedido web hecho después de abrir un link del DM de Instagram (cookie de 30 días)
        instagram: {
            type: {
                link: { type: Schema.Types.ObjectId, ref: "InstagramLink", required: true },
                code: { type: String, required: true },
                post: { type: Schema.Types.ObjectId, ref: "InstagramPost", required: true },
                product: { type: Schema.Types.ObjectId, ref: "Product", default: null },
            },
            required: false,
        },
        source: {
            type: String,
            // rma: reemplazo sin cargo por garantía (fuera de los reportes de ventas)
            enum: ["ecommerce", "admin", "rma"],
            required: true,
        },
        // Caso de garantía que originó el pedido de reemplazo (source "rma")
        rmaCaseId: { type: Schema.Types.ObjectId, ref: "RmaCase", default: undefined },
        subtotal: { type: Number, required: true },
        taxTotal: { type: Number, default: 0 },
        total: { type: Number, required: true },
        paidAmount: { type: Number, default: 0 },
        remainingAmount: { type: Number, default: 0 },
        datePaid: { type: Date, default: null },
        notes: { type: String, required: false },
        inventoryAllocatedAt: {
            type: Date,
            default: null,
        },
        vouchers: {
            type: [VoucherSchema],
            default: [],
        },
    },
    { timestamps: true },
);

OrderSchema.index({ createdAt: -1 });
OrderSchema.index({ customerEmail: 1 });
OrderSchema.index({ "instagram.post": 1 }, { sparse: true });

export const OrderModel = models.Order || model("Order", OrderSchema);
