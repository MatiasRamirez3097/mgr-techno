import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { normalizeSerial } from "@/lib/inventory/serial";
import { normalizeDocument, normalizeRmaNumber } from "@/lib/rma/rma";
import { mapRmaCaseToPublicDTO, type RmaCaseDoc } from "@/lib/mappers/rmaMapper";
import { publicRmaStatusSchema, storeRmaRequestSchema } from "@/lib/validators/rmaSchema";
import { notifyRmaCustomer } from "./notifyRmaCustomer";
import { sendDiscordNotification } from "@/lib/notifications/discord/sendDiscordNotification";
import { InventoryItemModel } from "@/models/InventoryItem";
import { OrderModel } from "@/models/Order";
import { RmaCaseModel } from "@/models/RmaCase";
import { createRmaCase } from "./createRmaCase";

// Solicitudes por documento en 24 h (evita que se carguen de a decenas)
const MAX_REQUESTS_PER_DAY = 3;

type OrderDocLean = { _id: Types.ObjectId; billing?: { document?: { number?: string } } };

const ownsOrder = (order: OrderDocLean, document: string) =>
    normalizeDocument(order.billing?.document?.number) === document;

/** Pedido del cliente por su número corto, sólo si el documento coincide. */
async function findOwnOrder(orderRef: string, document: string) {
    const clean = orderRef.replace(/^#/, "").trim().toLowerCase();
    if (!/^[a-f0-9]{4,24}$/.test(clean)) return null;
    const orders = await OrderModel.find({
        $expr: { $regexMatch: { input: { $toString: "$_id" }, regex: `${clean}$` } },
    })
        .select("billing.document.number")
        .limit(10)
        .lean<OrderDocLean[]>();
    const own = orders.filter((o) => ownsOrder(o, document));
    return own.length === 1 ? own[0] : null;
}

/** Unidad por serial, sólo si se le vendió a ese documento. */
async function findOwnUnit(serial: string, document: string) {
    const normalized = normalizeSerial(serial);
    if (!normalized) return null;
    const units = await InventoryItemModel.find({ serialNormalized: normalized, saleId: { $ne: null } })
        .select("saleId")
        .limit(5)
        .lean<{ _id: Types.ObjectId; saleId: Types.ObjectId }[]>();
    if (units.length === 0) return null;
    const orders = await OrderModel.find({ _id: { $in: units.map((u) => u.saleId) } })
        .select("billing.document.number")
        .lean<OrderDocLean[]>();
    const own = new Set(orders.filter((o) => ownsOrder(o, document)).map((o) => String(o._id)));
    const matches = units.filter((u) => own.has(String(u.saleId)));
    return matches.length === 1 ? matches[0] : null;
}

/**
 * Solicitud de garantía desde la tienda. Sólo se vincula al pedido o al serial si el documento
 * coincide con el de la compra; si no, queda con lo que escribió el cliente y se revisa a mano.
 */
export async function createStoreRmaRequest(data: unknown) {
    const parsed = storeRmaRequestSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);
    const input = parsed.data;
    // Bot: se responde como si nada para no darle pistas
    if (input.website) return { number: null };

    await connectDB();
    const document = normalizeDocument(input.document);

    const recent = await RmaCaseModel.countDocuments({
        origin: "store",
        "customer.documentNormalized": document,
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });
    if (recent >= MAX_REQUESTS_PER_DAY) {
        throw new BusinessError("Ya recibimos varias solicitudes tuyas hoy. Te vamos a contactar a la brevedad.", 429);
    }

    const unit = input.serialNumber ? await findOwnUnit(input.serialNumber, document) : null;
    const order = !unit && input.orderRef ? await findOwnOrder(input.orderRef, document) : null;
    if (!unit && !order && !input.productName) {
        throw new BusinessError(
            "No encontramos una compra con esos datos y tu documento. Indicá qué producto es y lo revisamos.",
            400,
        );
    }

    const rma = await createRmaCase(
        {
            inventoryItemId: unit ? String(unit._id) : null,
            orderId: order ? String(order._id) : null,
            serialNumber: input.serialNumber,
            productName: input.productName,
            customer: { name: input.name, email: input.email, phone: input.phone, document: input.document },
            issue: [input.issue, !unit && !order && input.orderRef ? `Pedido indicado: ${input.orderRef}` : ""]
                .filter(Boolean)
                .join("\n\n"),
        },
        "cliente (tienda)",
        "store",
        { skipSerialLookup: true },
    );

    await sendDiscordNotification({
        title: `Nueva solicitud de garantía ${rma.number}`,
        description: `${rma.productName}\n${rma.customer.name}${rma.orderId || rma.inventoryItemId ? "" : "\n⚠️ Sin compra vinculada: revisar"}`,
        color: 0xf59e0b,
    }).catch((error) => console.error("Error avisando la solicitud de RMA a Discord:", error));

    // Confirmación al cliente, con el número para consultar el estado
    await notifyRmaCustomer({ ...rma, _id: rma.id }, "requested");

    return { number: rma.number };
}

/** Estado de un caso para el cliente: número + documento de quien lo pidió. */
export async function getPublicRmaStatus(data: unknown) {
    const parsed = publicRmaStatusSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError("Ingresá el número de RMA y tu documento", 400);

    await connectDB();
    const doc = await RmaCaseModel.findOne({
        number: normalizeRmaNumber(parsed.data.number),
        "customer.documentNormalized": normalizeDocument(parsed.data.document),
    }).lean<RmaCaseDoc | null>();
    // Mismo mensaje si no existe o si el documento no coincide
    if (!doc) throw new BusinessError("No encontramos un caso con ese número y documento", 404);
    return mapRmaCaseToPublicDTO(doc);
}
