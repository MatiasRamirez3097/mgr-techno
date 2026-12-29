import mongoose, { type Types } from "mongoose";
import type { z } from "zod";
import { connectDB } from "@/lib/mongodb";
import { copyLotCost, LOT_COST_FIELDS, type LotCost } from "@/lib/inventory/lotCost";
import { BusinessError } from "@/lib/errors/BusinessError";
import { findDuplicateSerials, normalizeSerial } from "@/lib/inventory/serial";
import { editSerialSchema, registerSerialsSchema, setSerialConditionSchema } from "@/lib/validators/serialSchema";
import { InventoryItemModel } from "@/models/InventoryItem";
import { ProductModel } from "@/models/Product";
import { updateProductStock } from "@/services/products/updateProductStock";
import { recordSerialEvents } from "./recordSerialEvents";

type SerialDoc = {
    _id: Types.ObjectId;
    productId: Types.ObjectId;
    serialNumber?: string;
    status: string;
};

function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);
    return parsed.data;
}

async function findSerialItem(id: string) {
    if (!mongoose.isValidObjectId(id)) throw new BusinessError("Serial no encontrado", 404);
    const item = await InventoryItemModel.findById(id)
        .select("productId serialNumber status")
        .lean<SerialDoc | null>();
    if (!item?.serialNumber) throw new BusinessError("Serial no encontrado", 404);
    return item;
}

async function assertSerialFree(productId: Types.ObjectId | string, normalized: string, exceptId?: Types.ObjectId) {
    const clash = await InventoryItemModel.findOne({
        productId,
        serialNormalized: normalized,
        ...(exceptId ? { _id: { $ne: exceptId } } : {}),
    })
        .select("serialNumber")
        .lean<{ serialNumber: string } | null>();
    if (clash) throw new BusinessError(`El serial "${clash.serialNumber}" ya está cargado en este producto`, 409);
}

/** Corrige un serial mal cargado; el historial guarda el valor anterior. */
export async function editSerial(id: string, data: unknown, actor: string) {
    const { serialNumber } = parse(editSerialSchema, data);
    const normalized = normalizeSerial(serialNumber);
    if (!normalized) throw new BusinessError("El serial tiene que tener letras o números", 400);

    await connectDB();
    const item = await findSerialItem(id);
    if (item.serialNumber === serialNumber) return;
    await assertSerialFree(item.productId, normalized, item._id);

    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            await InventoryItemModel.updateOne(
                { _id: item._id },
                { $set: { serialNumber, serialNormalized: normalized } },
                { session },
            );
            await recordSerialEvents(
                [{ ...item, serialNumber }],
                { type: "edited", actor, note: `Antes: ${item.serialNumber}` },
                session,
            );
        });
    } finally {
        await session.endSession();
    }
}

/**
 * Marca una unidad en stock como defectuosa (sale del stock vendible) o la vuelve a
 * disponible. Sólo entre esos dos estados: lo vendido se maneja con un RMA.
 */
export async function setSerialCondition(id: string, data: unknown, actor: string) {
    const { defective, reason } = parse(setSerialConditionSchema, data);
    await connectDB();
    const item = await findSerialItem(id);

    const from = defective ? "available" : "defective";
    const to = defective ? "defective" : "available";
    if (item.status !== from) {
        throw new BusinessError(
            defective ? "Sólo se puede marcar defectuosa una unidad en stock" : "La unidad no está marcada como defectuosa",
            409,
        );
    }
    if (defective && !reason) throw new BusinessError("Indicá la falla", 400);

    const delta = defective ? -1 : 1;
    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            const updated = await InventoryItemModel.updateOne(
                { _id: item._id, status: from },
                {
                    $set: { status: to, ...(defective ? { defectDescription: reason } : {}) },
                    ...(defective ? {} : { $unset: { defectDescription: 1 } }),
                },
                { session },
            );
            if (updated.modifiedCount === 0) throw new BusinessError("La unidad cambió de estado; recargá", 409);

            // Valida que haya disponible (lo reservado es de pedidos) y recalcula combos
            await updateProductStock(String(item.productId), delta, 0, session);
            await ProductModel.updateOne({ _id: item.productId }, { $inc: { totalStock: delta } }, { session });

            await recordSerialEvents(
                [item],
                { type: defective ? "marked_defective" : "marked_available", actor, note: reason },
                session,
            );
        });
    } finally {
        await session.endSession();
    }
}

type LotDoc = {
    _id: Types.ObjectId;
    remainingQuantity: number;
    purchaseId?: Types.ObjectId;
    costPurchaseId?: Types.ObjectId | null;
    location?: string;
} & LotCost;

/**
 * Carga seriales a unidades que ya están en stock sin serial (productos que pasaron a
 * serializados con stock por lote). Toma las unidades de los lotes más viejos, conservando
 * su compra y su costo. El stock no cambia.
 */
export async function registerSerialsOnLots(data: unknown, actor: string) {
    const { productId, serials } = parse(registerSerialsSchema, data);
    const [duplicate] = findDuplicateSerials(serials);
    if (duplicate) throw new BusinessError(`El serial "${duplicate}" está repetido`, 400);

    await connectDB();
    const product = await ProductModel.findById(productId)
        .select("name hasSerialNumber")
        .lean<{ name: string; hasSerialNumber?: boolean } | null>();
    if (!product) throw new BusinessError("Producto no encontrado", 404);
    if (!product.hasSerialNumber) {
        throw new BusinessError("Primero marcá el producto como serializado", 400);
    }

    const normalized = serials.map(normalizeSerial);
    if (normalized.some((n) => !n)) throw new BusinessError("Cada serial tiene que tener letras o números", 400);
    const clash = await InventoryItemModel.findOne({ productId, serialNormalized: { $in: normalized } })
        .select("serialNumber")
        .lean<{ serialNumber: string } | null>();
    if (clash) throw new BusinessError(`El serial "${clash.serialNumber}" ya está cargado en este producto`, 409);

    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            const lots = await InventoryItemModel.find({
                productId,
                remainingQuantity: { $gt: 0 },
                $or: [{ serialNumber: { $exists: false } }, { serialNumber: null }, { serialNumber: "" }],
            })
                .select(`remainingQuantity purchaseId costPurchaseId location ${LOT_COST_FIELDS}`)
                .sort({ createdAt: 1 })
                .session(session)
                .lean<LotDoc[]>();

            const unserialized = lots.reduce((sum, lot) => sum + lot.remainingQuantity, 0);
            if (serials.length > unserialized) {
                throw new BusinessError(
                    `"${product.name}" tiene ${unserialized} unidades sin serial; cargaste ${serials.length}`,
                    400,
                );
            }

            const toCreate: Record<string, unknown>[] = [];
            let index = 0;
            for (const lot of lots) {
                if (index >= serials.length) break;
                const take = Math.min(lot.remainingQuantity, serials.length - index);
                await InventoryItemModel.updateOne(
                    { _id: lot._id, remainingQuantity: { $gte: take } },
                    { $inc: { remainingQuantity: -take } },
                    { session },
                );
                for (let i = 0; i < take; i++, index++) {
                    toCreate.push({
                        productId,
                        serialNumber: serials[index],
                        serialNormalized: normalized[index],
                        purchaseId: lot.purchaseId,
                        costPurchaseId: lot.costPurchaseId ?? null,
                        ...copyLotCost(lot),
                        location: lot.location ?? "main",
                        status: "available",
                        quantity: 1,
                        remainingQuantity: 1,
                    });
                }
            }

            const created = await InventoryItemModel.insertMany(toCreate, { session });
            await recordSerialEvents(created, { type: "registered", actor }, session);
        });
    } finally {
        await session.endSession();
    }
}

/** Unidades en stock sin serial de un producto (para saber cuántos seriales faltan cargar). */
export async function countUnserializedUnits(productId: string) {
    await connectDB();
    const [row] = await InventoryItemModel.aggregate<{ total: number }>([
        {
            $match: {
                productId: new mongoose.Types.ObjectId(productId),
                remainingQuantity: { $gt: 0 },
                $or: [{ serialNumber: { $exists: false } }, { serialNumber: null }, { serialNumber: "" }],
            },
        },
        { $group: { _id: null, total: { $sum: "$remainingQuantity" } } },
    ]);
    return row?.total ?? 0;
}
