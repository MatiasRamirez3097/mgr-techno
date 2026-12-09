import { connectDB } from "@/lib/mongodb";
import { OrderModel } from "@/models/Order";
import { BusinessError } from "@/lib/errors/BusinessError";
import { andreaniLabelSchema } from "@/lib/validators/andreaniLabelSchema";
import { createAndreaniShipment } from "@/lib/shipping/andreani/client";
import {
    buildAndreaniShipmentBody,
    missingShipmentData,
    type AndreaniShipmentInput,
} from "@/lib/shipping/andreani/shipmentOrder";
import { getShippingSettings } from "@/services/settings/getShippingSettings";
import { getMissingAndreaniConfig } from "./getAndreaniLabelDraft";
import { getAndreaniContract } from "@/lib/andreani";
import { isAndreaniShippingMethod } from "@/lib/shipping/andreani/methods";

// Si una generación anterior se cortó (timeout de la función), el candado se libera solo
const LOCK_MS = 2 * 60 * 1000;

/** Pedido sin etiqueta (generada o manual) y sin otra generación en curso. */
export function labelFreeFilter(now: Date) {
    return {
        "shippingLabel.createdAt": { $exists: false },
        $or: [
            { shippingLabelLockedAt: { $exists: false } },
            { shippingLabelLockedAt: null },
            { shippingLabelLockedAt: { $lt: new Date(now.getTime() - LOCK_MS) } },
        ],
    };
}

/**
 * Da de alta el envío en Andreani con el bulto que confirmó el admin y guarda el número
 * de envío en el pedido. Si el pedido no tenía código de seguimiento, usa ese número.
 */
export async function createAndreaniLabel(orderId: string, data: unknown) {
    const input = andreaniLabelSchema.parse(data);
    await connectDB();

    const order = await OrderModel.findById(orderId, {
        status: 1,
        paymentStatus: 1,
        payments: 1,
        shippingMethod: 1,
        shippingLabel: 1,
    }).lean<{
        status: string;
        paymentStatus?: string;
        payments?: { method?: string }[];
        shippingMethod?: { method?: string; trackingCode?: string };
        shippingLabel?: { createdAt?: Date };
    }>();
    if (!order) throw new BusinessError("Orden no encontrada", 404);
    if (!isAndreaniShippingMethod(order.shippingMethod?.method)) {
        throw new BusinessError("La orden no se envía por Andreani", 400);
    }
    if (["cancelled", "refunded", "failed"].includes(order.status)) {
        throw new BusinessError("La orden está cerrada: no se puede generar la etiqueta", 400);
    }
    // Mismo criterio que para avanzar el estado: pago confirmado o algún pago en efectivo
    const hasCash = (order.payments || []).some((p: { method?: string }) => p.method === "cash");
    if (order.paymentStatus !== "paid" && !hasCash) {
        throw new BusinessError("El pago no está confirmado: registralo antes de generar la etiqueta", 400);
    }
    if (order.shippingLabel?.createdAt) {
        throw new BusinessError("La orden ya tiene una etiqueta de Andreani", 409);
    }

    const settings = await getShippingSettings();
    const missingConfig = getMissingAndreaniConfig(settings, input.destinationType);
    if (missingConfig.length) {
        throw new BusinessError(`Falta configurar: ${missingConfig.join(", ")}`, 400);
    }

    const contract = getAndreaniContract(input.destinationType) || "";

    const shipment: AndreaniShipmentInput = {
        contract,
        package: input.package,
        declaredValue: input.declaredValue,
        recipient: input.recipient,
        destination:
            input.destinationType === "branch"
                ? { type: "branch", branchId: input.branchId }
                : { type: "home", address: input.address },
        sender: settings.andreaniSender,
        origin: settings.andreaniOrigin,
    };
    const missing = missingShipmentData(shipment);
    if (missing.length) throw new BusinessError(`Faltan datos: ${missing.join(", ")}`, 400);

    // Candado: dos clics seguidos no generan dos envíos
    const now = new Date();
    const locked = await OrderModel.findOneAndUpdate(
        {
            _id: orderId,
            ...labelFreeFilter(now),
        },
        { $set: { shippingLabelLockedAt: now } },
        { projection: { _id: 1 } },
    );
    if (!locked) throw new BusinessError("La etiqueta ya se está generando: esperá unos segundos", 409);

    let result;
    try {
        result = await createAndreaniShipment(buildAndreaniShipmentBody(shipment));
    } catch (error) {
        await OrderModel.updateOne({ _id: orderId }, { $unset: { shippingLabelLockedAt: 1 } });
        throw error;
    }

    const label = {
        carrier: "andreani" as const,
        shipmentNumber: result.shipmentNumber,
        labelUrl: result.labelUrl,
        status: result.status,
        destinationType: input.destinationType,
        branchId: input.destinationType === "branch" ? input.branchId : undefined,
        package: input.package,
        declaredValue: Math.round(input.declaredValue),
        createdAt: now,
    };

    try {
        await OrderModel.updateOne(
            { _id: orderId },
            {
                $set: {
                    shippingLabel: label,
                    ...(order.shippingMethod?.trackingCode
                        ? {}
                        : { "shippingMethod.trackingCode": result.shipmentNumber }),
                },
                $unset: { shippingLabelLockedAt: 1 },
            },
        );
    } catch (error) {
        // El envío ya existe en Andreani: que el número quede en el log para recuperarlo
        console.error(`Envío Andreani ${result.shipmentNumber} creado pero no guardado en la orden ${orderId}:`, error);
        throw new BusinessError(
            `Andreani creó el envío ${result.shipmentNumber} pero no se pudo guardar en la orden. Anotá el número.`,
            500,
        );
    }

    return { shipmentNumber: result.shipmentNumber, status: result.status };
}
