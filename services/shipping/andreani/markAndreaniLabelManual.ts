import { connectDB } from "@/lib/mongodb";
import { OrderModel } from "@/models/Order";
import { BusinessError } from "@/lib/errors/BusinessError";
import { andreaniManualLabelSchema } from "@/lib/validators/andreaniLabelSchema";
import { isAndreaniShippingMethod } from "@/lib/shipping/andreani/methods";
import { labelFreeFilter } from "./createAndreaniLabel";

/**
 * Marca que la etiqueta de Andreani ya se hizo por fuera del sistema (por ejemplo, en la web
 * de Andreani antes de que existiera la generación desde el admin). No da de alta nada en
 * Andreani: sólo evita que se genere otra. Si viene el número de envío y el pedido no tenía
 * código de seguimiento, lo usa.
 */
export async function markAndreaniLabelManual(orderId: string, data: unknown) {
    const { shipmentNumber } = andreaniManualLabelSchema.parse(data);
    await connectDB();

    const order = await OrderModel.findById(orderId, { status: 1, shippingMethod: 1 }).lean<{
        status: string;
        shippingMethod?: { method?: string; trackingCode?: string; andreaniBranch?: { id?: string } };
    }>();
    if (!order) throw new BusinessError("Orden no encontrada", 404);
    if (!isAndreaniShippingMethod(order.shippingMethod?.method)) {
        throw new BusinessError("La orden no se envía por Andreani", 400);
    }
    if (["cancelled", "refunded", "failed"].includes(order.status)) {
        throw new BusinessError("La orden está cerrada", 400);
    }

    const now = new Date();
    const toBranch = order.shippingMethod?.method === "andreani_branch";
    const branchId = toBranch ? order.shippingMethod?.andreaniBranch?.id : undefined;
    const label = {
        carrier: "andreani" as const,
        manual: true,
        ...(shipmentNumber ? { shipmentNumber } : {}),
        destinationType: toBranch ? ("branch" as const) : ("home" as const),
        ...(branchId ? { branchId } : {}),
        createdAt: now,
    };

    const updated = await OrderModel.findOneAndUpdate(
        { _id: orderId, ...labelFreeFilter(now) },
        {
            $set: {
                shippingLabel: label,
                ...(shipmentNumber && !order.shippingMethod?.trackingCode
                    ? { "shippingMethod.trackingCode": shipmentNumber }
                    : {}),
            },
        },
        { projection: { _id: 1 } },
    );
    if (!updated) {
        throw new BusinessError("La orden ya tiene etiqueta o se está generando una: recargá la página", 409);
    }
    return { shipmentNumber: shipmentNumber || null };
}

/** Deshace la marca manual (sólo la manual: una etiqueta generada en Andreani no se borra). */
export async function unmarkAndreaniLabelManual(orderId: string) {
    await connectDB();
    const result = await OrderModel.updateOne(
        { _id: orderId, "shippingLabel.manual": true },
        { $unset: { shippingLabel: 1 } },
    );
    if (!result.matchedCount) {
        throw new BusinessError("La orden no tiene una etiqueta marcada a mano", 404);
    }
}
