import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { mapRmaCaseToDTO, type RmaCaseDoc } from "@/lib/mappers/rmaMapper";
import { OrderModel } from "@/models/Order";
import { ProductModel } from "@/models/Product";
import { RmaCaseModel } from "@/models/RmaCase";
import { createAdminOrder } from "@/services/orders/createAdminOrder";

// Antes de recibir la unidad también se puede (reemplazo anticipado); no en solicitudes sin aceptar
const REPLACEABLE = ["open", "received", "diagnosing", "with_supplier", "resolved"];

const schema = z.object({
    // Producto a entregar; por defecto el mismo del caso
    productId: z.string().regex(/^[a-f\d]{24}$/i, "Producto inválido").optional(),
});

type OriginalOrder = {
    customerId: Types.ObjectId;
    customerEmail?: string;
    billing: {
        firstName?: string;
        lastName?: string;
        address?: string;
        city?: string;
        state?: string;
        postcode?: string;
        phone?: string;
        country?: string;
        document: { documentType: string; number: string };
    };
};

/**
 * Pedido sin cargo con el producto de reemplazo (source "rma"): reserva stock como cualquier
 * pedido y el serial se asigna desde el pedido, igual que en una venta. No se factura (la
 * venta original ya está facturada) y no cuenta en los reportes de ventas.
 */
export async function createRmaReplacement(id: string, data: unknown, actor: string) {
    const parsed = schema.safeParse(data ?? {});
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);
    if (!mongoose.isValidObjectId(id)) throw new BusinessError("Caso no encontrado", 404);

    await connectDB();
    const rma = await RmaCaseModel.findById(id).lean<(RmaCaseDoc & { replacementOrderId?: Types.ObjectId | null }) | null>();
    if (!rma) throw new BusinessError("Caso no encontrado", 404);
    if (!REPLACEABLE.includes(rma.status)) {
        throw new BusinessError("Aceptá la solicitud antes de generar el reemplazo", 409);
    }
    if (rma.replacementOrderId) throw new BusinessError("Este caso ya tiene un pedido de reemplazo", 409);
    if (!rma.orderId) {
        throw new BusinessError("El caso no está vinculado a un pedido: no hay a quién asignarle el reemplazo", 400);
    }

    const productId = parsed.data.productId ?? (rma.productId ? String(rma.productId) : null);
    if (!productId) throw new BusinessError("Elegí el producto a entregar", 400);

    const [original, product] = await Promise.all([
        OrderModel.findById(rma.orderId).select("customerId customerEmail billing").lean<OriginalOrder | null>(),
        ProductModel.findById(productId).select("name taxRate type").lean<{ name: string; taxRate?: number; type?: string } | null>(),
    ]);
    if (!original) throw new BusinessError("No se encontró el pedido original", 404);
    if (!product) throw new BusinessError("Producto no encontrado", 404);
    if (product.type === "bundle") throw new BusinessError("El reemplazo no puede ser un combo", 400);

    const b = original.billing;
    let replacementOrderId: Types.ObjectId | null = null;

    await createAdminOrder(
        {
            source: "admin",
            customerId: String(original.customerId),
            customerEmail: original.customerEmail ?? "",
            status: "processing",
            items: [{ productId, quantity: 1, unitPrice: 0, taxRate: product.taxRate ?? 10.5 }],
            payments: [],
            shippingMethod: { method: "local_pickup", cost: 0 },
            billing: {
                firstName: b.firstName ?? "",
                lastName: b.lastName ?? "",
                address: b.address ?? "",
                city: b.city ?? "",
                state: b.state ?? "",
                postcode: b.postcode ?? "",
                phone: b.phone ?? "",
                country: b.country ?? "AR",
                document: b.document,
            },
            notes: `Reemplazo sin cargo por garantía ${rma.number}`,
        },
        {
            rmaCaseId: rma._id,
            afterCreate: async (order, session) => {
                replacementOrderId = order._id;
                const updated = await RmaCaseModel.updateOne(
                    { _id: rma._id, replacementOrderId: null },
                    {
                        $set: { replacementOrderId: order._id },
                        $push: {
                            events: {
                                type: "note",
                                text: `Reemplazo: ${product.name} (pedido #${String(order._id).slice(-6).toUpperCase()})`,
                                actor,
                                at: new Date(),
                            },
                        },
                    },
                    { session },
                );
                if (updated.modifiedCount === 0) throw new BusinessError("Este caso ya tiene un pedido de reemplazo", 409);
            },
        },
    );

    const doc = await RmaCaseModel.findById(rma._id).lean<RmaCaseDoc>();
    return { rma: mapRmaCaseToDTO(doc!), orderId: String(replacementOrderId) };
}
