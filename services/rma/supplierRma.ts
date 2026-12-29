import mongoose, { type ClientSession, type Types } from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/mongodb";
import { copyLotCost, LOT_COST_FIELDS, type LotCost } from "@/lib/inventory/lotCost";
import { CURRENCIES, formatMoney } from "@/lib/money/money";
import { hasValidUsdRate } from "@/lib/purchases/usdRate";
import { BusinessError } from "@/lib/errors/BusinessError";
import { normalizeSerial } from "@/lib/inventory/serial";
import { computeSupplierWarranty, resolveSupplierWarrantyMonths } from "@/lib/inventory/warranty";
import { SENDABLE_TO_SUPPLIER, SUPPLIER_OUTCOMES, SUPPLIER_OUTCOME_LABELS } from "@/lib/rma/rma";
import { mapRmaCaseToDTO, type RmaCaseDoc } from "@/lib/mappers/rmaMapper";
import { InventoryItemModel } from "@/models/InventoryItem";
import { PurchaseModel } from "@/models/Purchase";
import { RmaCaseModel } from "@/models/RmaCase";
import { SupplierModel } from "@/models/Supplier";
import { recordSerialEvents } from "@/services/serials/recordSerialEvents";
import { notifyRmaCustomer } from "./notifyRmaCustomer";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "ID inválido");

const sendSchema = z.object({
    supplierId: objectId.optional().nullable(),
    reference: z.string().trim().max(200).optional().default(""),
    note: z.string().trim().max(2000).optional().default(""),
    notifyCustomer: z.boolean().optional().default(true),
});

const returnSchema = z
    .object({
        outcome: z.enum(SUPPLIER_OUTCOMES),
        newSerialNumber: z.string().trim().max(100).optional().default(""),
        creditAmount: z.number().min(0).optional().nullable(),
        creditCurrency: z.enum(CURRENCIES).optional().default("ARS"),
        creditExchangeRate: z.number().positive().optional().nullable(),
        note: z.string().trim().max(2000).optional().default(""),
    })
    .refine((d) => d.outcome !== "replaced" || d.newSerialNumber, {
        message: "Cargá el serial de la unidad nueva",
        path: ["newSerialNumber"],
    })
    .refine(
        (d) =>
            d.outcome !== "credit" ||
            !d.creditAmount ||
            hasValidUsdRate({ currency: d.creditCurrency, exchangeRate: d.creditExchangeRate }),
        { message: "Cargá la cotización del dólar de la nota de crédito", path: ["creditExchangeRate"] },
    );

type UnitDoc = {
    _id: Types.ObjectId;
    productId: Types.ObjectId;
    serialNumber?: string;
    status: string;
    purchaseId?: Types.ObjectId | null;
    saleId?: Types.ObjectId | null;
    costPurchaseId?: Types.ObjectId | null;
    location?: string;
} & LotCost;

async function loadCase(id: string) {
    if (!mongoose.isValidObjectId(id)) throw new BusinessError("Caso no encontrado", 404);
    const doc = await RmaCaseModel.findById(id).lean<RmaCaseDoc | null>();
    if (!doc) throw new BusinessError("Caso no encontrado", 404);
    return doc;
}

async function loadUnit(id: Types.ObjectId | null | undefined, session?: ClientSession) {
    if (!id) return null;
    return InventoryItemModel.findById(id)
        .select(`productId serialNumber status purchaseId costPurchaseId saleId location ${LOT_COST_FIELDS}`)
        .session(session ?? null)
        .lean<UnitDoc | null>();
}

/**
 * Proveedor al que se le reclama la unidad (el de su compra) y si todavía está en garantía
 * con él. Sirve para mostrarlo antes de enviar.
 */
export async function getSupplierClaimInfo(rma: { inventoryItemId?: Types.ObjectId | string | null }) {
    await connectDB();
    const unit = rma.inventoryItemId
        ? await InventoryItemModel.findById(rma.inventoryItemId)
              .select("purchaseId productId")
              .lean<{ purchaseId?: Types.ObjectId; productId: Types.ObjectId } | null>()
        : null;
    const purchase = unit?.purchaseId
        ? await PurchaseModel.findById(unit.purchaseId)
              .select("supplierId supplierName receivedAt items.productId items.warrantyMonths")
              .lean<{
                  supplierId?: Types.ObjectId;
                  supplierName?: string;
                  receivedAt?: Date | null;
                  items?: { productId?: Types.ObjectId; warrantyMonths?: number | null }[];
              } | null>()
        : null;
    const supplier = purchase?.supplierId
        ? await SupplierModel.findById(purchase.supplierId)
              .select("name warrantyMonths")
              .lean<{ _id: Types.ObjectId; name: string; warrantyMonths?: number | null } | null>()
        : null;
    const months = resolveSupplierWarrantyMonths(purchase?.items, unit?.productId, supplier?.warrantyMonths);
    const warranty = purchase?.receivedAt && months ? computeSupplierWarranty(purchase.receivedAt, months.months) : null;
    return {
        supplierId: supplier ? String(supplier._id) : null,
        supplierName: supplier?.name ?? purchase?.supplierName ?? null,
        purchaseReceivedAt: purchase?.receivedAt ?? null,
        warranty,
    };
}

/** Manda la unidad al proveedor: el caso pasa a "En el proveedor". */
export async function sendRmaToSupplier(id: string, data: unknown, actor: string) {
    const parsed = sendSchema.safeParse(data ?? {});
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);
    const { reference, note } = parsed.data;

    await connectDB();
    const rma = await loadCase(id);
    if (!SENDABLE_TO_SUPPLIER.includes(rma.status)) {
        throw new BusinessError("Sólo se puede enviar al proveedor un equipo recibido o en revisión", 409);
    }

    const info = await getSupplierClaimInfo(rma);
    const supplierId = parsed.data.supplierId ?? info.supplierId;
    const supplier = supplierId
        ? await SupplierModel.findById(supplierId).select("name warrantyMonths").lean<{ _id: Types.ObjectId; name: string } | null>()
        : null;
    if (!supplier) throw new BusinessError("Elegí el proveedor", 400);
    // La garantía calculada sólo vale si se manda al proveedor de la compra
    const warranty = String(supplier._id) === info.supplierId ? info.warranty : null;

    const now = new Date();
    const warrantyText =
        warranty === null ? "" : warranty.active ? " (en garantía con el proveedor)" : " (garantía del proveedor vencida)";

    const session = await mongoose.startSession();
    try {
        let updated: RmaCaseDoc | null = null;
        await session.withTransaction(async () => {
            updated = await RmaCaseModel.findOneAndUpdate(
                { _id: rma._id, status: rma.status },
                {
                    $set: { status: "with_supplier" },
                    $push: {
                        supplierShipments: {
                            supplierId: supplier._id,
                            supplierName: supplier.name,
                            sentAt: now,
                            reference,
                            inWarranty: warranty ? warranty.active : null,
                            warrantyExpiresAt: warranty?.expiresAt ?? null,
                            inventoryItemId: rma.inventoryItemId ?? null,
                            note,
                        },
                        events: {
                            type: "status",
                            status: "with_supplier",
                            text: [`Enviado a ${supplier.name}${warrantyText}`, reference && `Guía/remito: ${reference}`, note]
                                .filter(Boolean)
                                .join("\n"),
                            actor,
                            at: now,
                        },
                    },
                },
                { returnDocument: "after", session },
            ).lean<RmaCaseDoc | null>();
            if (!updated) throw new BusinessError("El caso cambió mientras tanto; recargá", 409);

            const unit = await loadUnit(rma.inventoryItemId, session);
            if (unit) {
                await recordSerialEvents(
                    [unit],
                    { type: "rma_sent_supplier", rmaId: rma._id, actor, note: supplier.name },
                    session,
                );
            }
        });
        if (parsed.data.notifyCustomer && (await notifyRmaCustomer(updated!, "with_supplier"))) {
            return mapRmaCaseToDTO(await loadCase(id));
        }
        return mapRmaCaseToDTO(updated!);
    } finally {
        await session.endSession();
    }
}

/**
 * Registra lo que devolvió el proveedor y vuelve el caso a "En revisión" para resolverlo
 * con el cliente:
 * - repaired / rejected: vuelve la misma unidad.
 * - replaced: la unidad vieja queda "devuelta al proveedor" y entra una nueva (misma compra y
 *   costo) que pasa a ser la unidad del caso; al resolver se elige su destino como siempre.
 * - credit: el proveedor se queda con la unidad y da una nota de crédito.
 */
export async function registerSupplierReturn(id: string, data: unknown, actor: string) {
    const parsed = returnSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);
    const { outcome, newSerialNumber, creditAmount, creditCurrency, creditExchangeRate, note } = parsed.data;

    await connectDB();
    const rma = await loadCase(id);
    if (rma.status !== "with_supplier") throw new BusinessError("El caso no está en el proveedor", 409);
    const shipments = rma.supplierShipments ?? [];
    const shipment = shipments[shipments.length - 1];
    if (!shipment || shipment.returnedAt) throw new BusinessError("No hay un envío pendiente de devolución", 409);

    const now = new Date();
    const session = await mongoose.startSession();
    try {
        let updated: RmaCaseDoc | null = null;
        await session.withTransaction(async () => {
            const unit = await loadUnit(rma.inventoryItemId, session);
            const set: Record<string, unknown> = {
                status: "diagnosing",
                [`supplierShipments.${shipments.length - 1}.returnedAt`]: now,
                [`supplierShipments.${shipments.length - 1}.outcome`]: outcome,
                [`supplierShipments.${shipments.length - 1}.note`]: [shipment.note, note].filter(Boolean).join("\n"),
            };

            if (outcome === "credit") {
                set[`supplierShipments.${shipments.length - 1}.creditAmount`] = creditAmount ?? null;
                set[`supplierShipments.${shipments.length - 1}.creditCurrency`] = creditCurrency;
                set[`supplierShipments.${shipments.length - 1}.creditExchangeRate`] =
                    creditCurrency === "USD" ? (creditExchangeRate ?? null) : null;
            }

            if ((outcome === "replaced" || outcome === "credit") && unit) {
                await InventoryItemModel.updateOne(
                    { _id: unit._id },
                    { $set: { status: "returned_to_supplier" } },
                    { session },
                );
                await recordSerialEvents([unit], { type: "rma_kept_by_supplier", rmaId: rma._id, actor }, session);
            }

            if (outcome === "replaced") {
                const productId = unit?.productId ?? rma.productId;
                if (!productId) throw new BusinessError("El caso no tiene producto: no se puede cargar la unidad nueva", 400);
                const normalized = normalizeSerial(newSerialNumber);
                if (!normalized) throw new BusinessError("El serial nuevo tiene que tener letras o números", 400);
                const clash = await InventoryItemModel.exists({ productId, serialNormalized: normalized }).session(session);
                if (clash) throw new BusinessError(`El serial "${newSerialNumber}" ya está cargado en este producto`, 409);

                // La unidad nueva queda en el caso (estado "rma") y conserva la venta original
                const [created] = await InventoryItemModel.create(
                    [
                        {
                            productId,
                            serialNumber: newSerialNumber,
                            serialNormalized: normalized,
                            purchaseId: unit?.purchaseId ?? null,
                            saleId: unit?.saleId ?? rma.orderId ?? null,
                            costPurchaseId: unit?.costPurchaseId ?? null,
                            ...copyLotCost(unit),
                            location: unit?.location ?? "main",
                            status: "rma",
                            quantity: 1,
                            remainingQuantity: 1,
                        },
                    ],
                    { session },
                );
                await recordSerialEvents(
                    [created],
                    {
                        type: "rma_supplier_replacement",
                        rmaId: rma._id,
                        actor,
                        note: unit?.serialNumber ? `Reemplaza a ${unit.serialNumber}` : "",
                    },
                    session,
                );
                set.inventoryItemId = created._id;
                set.serialNumber = newSerialNumber;
                set[`supplierShipments.${shipments.length - 1}.newInventoryItemId`] = created._id;
                set[`supplierShipments.${shipments.length - 1}.newSerialNumber`] = newSerialNumber;
            } else if ((outcome === "repaired" || outcome === "rejected") && unit) {
                await recordSerialEvents([unit], { type: "rma_back_from_supplier", rmaId: rma._id, actor }, session);
            }

            const text = [
                `${shipment.supplierName}: ${SUPPLIER_OUTCOME_LABELS[outcome]}`,
                outcome === "replaced" ? `Serial nuevo: ${newSerialNumber}` : "",
                outcome === "credit" && creditAmount != null 
                    ? `Nota de crédito: ${formatMoney(creditAmount, creditCurrency)}${
                          creditCurrency === "USD" && creditExchangeRate ? ` (dólar a ${formatMoney(creditExchangeRate)})` : ""
                      }`
                    : "",
                note,
            ]
                .filter(Boolean)
                .join("\n");

            updated = await RmaCaseModel.findOneAndUpdate(
                { _id: rma._id, status: "with_supplier" },
                {
                    $set: set,
                    $push: { events: { type: "status", status: "diagnosing", text, actor, at: now } },
                },
                { returnDocument: "after", session },
            ).lean<RmaCaseDoc | null>();
            if (!updated) throw new BusinessError("El caso cambió mientras tanto; recargá", 409);
        });
        return mapRmaCaseToDTO(updated!);
    } finally {
        await session.endSession();
    }
}
