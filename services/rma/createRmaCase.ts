import mongoose, { isValidObjectId, type Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { getNextSequence } from "@/lib/counters/getNextGenericNumber";
import { computeWarranty } from "@/lib/inventory/warranty";
import { normalizeSerial } from "@/lib/inventory/serial";
import { ACTIVE_RMA_STATUSES, formatRmaNumber, normalizeDocument, type RmaStatus } from "@/lib/rma/rma";
import { createRmaCaseSchema, type CreateRmaCaseInput } from "@/lib/validators/rmaSchema";
import { mapRmaCaseToDTO, type RmaCaseDoc } from "@/lib/mappers/rmaMapper";
import { InventoryItemModel } from "@/models/InventoryItem";
import { OrderModel } from "@/models/Order";
import { ProductModel } from "@/models/Product";
import { RmaCaseModel } from "@/models/RmaCase";
import { getWarrantySettings } from "@/services/settings/getWarrantySettings";
import { receiveRmaUnit } from "./rmaInventory";

type OrderDoc = {
    _id: Types.ObjectId;
    customerId?: Types.ObjectId;
    customerEmail?: string;
    createdAt: Date;
    datePaid?: Date | null;
    billing?: { firstName?: string; lastName?: string; phone?: string; document?: { number?: string } };
};

/** Pedido por su número corto (últimos caracteres del id, como se muestra) o por el id completo. */
export async function findOrderByRef(ref: string, filter: Record<string, unknown> = {}) {
    const clean = ref.replace(/^#/, "").trim().toLowerCase();
    if (!/^[a-f0-9]{4,24}$/.test(clean)) return null;
    if (clean.length === 24) {
        return OrderModel.findOne({ _id: clean, ...filter }).select("_id").lean<{ _id: Types.ObjectId } | null>();
    }
    const matches = await OrderModel.find({
        ...filter,
        $expr: { $regexMatch: { input: { $toString: "$_id" }, regex: `${clean}$` } },
    })
        .select("_id")
        .limit(2)
        .lean<{ _id: Types.ObjectId }[]>();
    return matches.length === 1 ? matches[0] : null;
}

/** Unidad por serial tipeado (en un producto, si se sabe cuál). */
async function findUnitBySerial(serial: string, productId: string | null) {
    const normalized = normalizeSerial(serial);
    if (!normalized) return null;
    const items = await InventoryItemModel.find({
        serialNormalized: normalized,
        ...(productId ? { productId } : {}),
    })
        .select("_id")
        .limit(2)
        .lean<{ _id: Types.ObjectId }[]>();
    if (items.length > 1) {
        throw new BusinessError("Ese serial está cargado en más de un producto; abrí el caso desde la ficha del serial", 409);
    }
    return items[0] ?? null;
}

/** Datos del caso a partir de lo que se cargó: serial → pedido → cliente y garantía. */
export async function resolveRmaLinks(input: CreateRmaCaseInput, options: { skipSerialLookup?: boolean } = {}) {
    let inventoryItemId = input.inventoryItemId ?? null;
    let orderId = input.orderId ?? null;
    let productId = input.productId ?? null;
    let serialNumber = input.serialNumber;

    if (!inventoryItemId && input.serialNumber && !options.skipSerialLookup) {
        const unit = await findUnitBySerial(input.serialNumber, productId);
        if (unit) inventoryItemId = String(unit._id);
    }
    if (!orderId && input.orderRef) {
        const found = await findOrderByRef(input.orderRef);
        if (!found) throw new BusinessError(`No se encontró el pedido ${input.orderRef}`, 404);
        orderId = String(found._id);
    }

    if (inventoryItemId) {
        const item = await InventoryItemModel.findById(inventoryItemId)
            .select("productId serialNumber saleId")
            .lean<{ productId: Types.ObjectId; serialNumber?: string; saleId?: Types.ObjectId | null } | null>();
        if (!item) throw new BusinessError("Serial no encontrado", 404);
        serialNumber = item.serialNumber ?? "";
        productId = String(item.productId);
        if (!orderId && item.saleId) orderId = String(item.saleId);
        inventoryItemId = String(inventoryItemId);
    }

    const [order, product] = await Promise.all([
        orderId && isValidObjectId(orderId)
            ? OrderModel.findById(orderId)
                  .select("customerId customerEmail createdAt datePaid billing")
                  .lean<OrderDoc | null>()
            : null,
        productId
            ? ProductModel.findById(productId).select("name warrantyMonths").lean<{
                  name: string;
                  warrantyMonths?: number | null;
              } | null>()
            : null,
    ]);
    if (orderId && !order) throw new BusinessError("Pedido no encontrado", 404);

    const billing = order?.billing;
    const customer = {
        customerId: order?.customerId ?? null,
        name: input.customer.name || [billing?.firstName, billing?.lastName].filter(Boolean).join(" "),
        email: input.customer.email || order?.customerEmail || "",
        phone: input.customer.phone || billing?.phone || "",
        document: input.customer.document || billing?.document?.number || "",
    };

    let inWarranty: boolean | null = null;
    let warrantyExpiresAt: Date | null = null;
    if (order) {
        const settings = await getWarrantySettings();
        const warranty = computeWarranty(
            order.datePaid ?? order.createdAt,
            product?.warrantyMonths,
            settings.defaultWarrantyMonths,
        );
        inWarranty = warranty.active;
        warrantyExpiresAt = warranty.expiresAt;
    }

    return {
        inventoryItemId,
        orderId: order ? order._id : null,
        productId: product ? productId : null,
        productName: product?.name || input.productName,
        serialNumber,
        customer,
        inWarranty,
        warrantyExpiresAt,
    };
}

/**
 * Abre un caso de RMA. Desde la tienda queda "requested"; desde el panel, "open" o
 * "received" si el equipo ya está en el local (la unidad pasa a estado "rma").
 */
export async function createRmaCase(
    data: unknown,
    actor: string,
    origin: "store" | "admin",
    // Desde la tienda el serial tipeado no se vincula sin verificar al dueño (ver createStoreRmaRequest)
    options: { skipSerialLookup?: boolean } = {},
) {
    const parsed = createRmaCaseSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);
    const input = parsed.data;

    await connectDB();
    const links = await resolveRmaLinks(input, options);
    if (!links.productName) throw new BusinessError("Indicá el producto", 400);
    if (!links.customer.name) throw new BusinessError("Indicá el nombre del cliente", 400);

    if (links.inventoryItemId) {
        const active = await RmaCaseModel.findOne({
            inventoryItemId: links.inventoryItemId,
            status: { $in: ACTIVE_RMA_STATUSES },
        })
            .select("number")
            .lean<{ number: string } | null>();
        if (active) throw new BusinessError(`Este serial ya tiene un caso abierto: ${active.number}`, 409);
    }

    const status: RmaStatus = origin === "store" ? "requested" : input.alreadyReceived ? "received" : "open";
    const now = new Date();
    const number = formatRmaNumber(await getNextSequence("rma"));

    const session = await mongoose.startSession();
    try {
        let created: RmaCaseDoc | undefined;
        await session.withTransaction(async () => {
            const [doc] = await RmaCaseModel.create(
                [
                    {
                        number,
                        status,
                        origin,
                        customer: { ...links.customer, documentNormalized: normalizeDocument(links.customer.document) },
                        orderId: links.orderId,
                        productId: links.productId,
                        productName: links.productName,
                        inventoryItemId: links.inventoryItemId,
                        serialNumber: links.serialNumber,
                        issue: input.issue,
                        accessories: input.accessories,
                        inWarranty: links.inWarranty,
                        warrantyExpiresAt: links.warrantyExpiresAt,
                        receivedAt: status === "received" ? now : null,
                        events: [{ type: "status", status, actor, at: now }],
                    },
                ],
                { session },
            );
            created = doc.toObject() as RmaCaseDoc;
            if (status === "received") await receiveRmaUnit(created, actor, session);
        });
        return mapRmaCaseToDTO(created!);
    } finally {
        await session.endSession();
    }
}
