import { connectDB } from "@/lib/mongodb";
import { InventoryItemModel } from "@/models/InventoryItem";
import { OrderModel } from "@/models/Order";
import { PurchaseModel } from "@/models/Purchase";
import { SerialEventModel } from "@/models/SerialEvent";
import { planNormalization, planReconstructedEvents, type BackfillItem } from "@/lib/inventory/serialBackfill";

// Índice viejo: el serial era único en todo el inventario. Ahora es único por producto.
const LEGACY_UNIQUE_INDEX = "serialNumber_1";

type LeanItem = {
    _id: unknown;
    productId: unknown;
    serialNumber: string;
    serialNormalized?: string | null;
    purchaseId?: unknown;
    saleId?: unknown;
    createdAt: Date;
};

async function legacyIndexExists() {
    const indexes = await InventoryItemModel.collection.indexes().catch(() => []);
    return indexes.some((index) => index.name === LEGACY_UNIQUE_INDEX);
}

/** Cuánto falta migrar; null en `pending` si ya no queda nada. */
export async function getSerialMigrationStatus() {
    await connectDB();
    const [withoutNormalized, legacyIndex] = await Promise.all([
        InventoryItemModel.countDocuments({
            serialNumber: { $type: "string", $ne: "" },
            serialNormalized: { $exists: false },
        }),
        legacyIndexExists(),
    ]);
    return { withoutNormalized, legacyIndex, done: withoutNormalized === 0 && !legacyIndex };
}

/**
 * Migración de los seriales cargados antes del historial. Se puede correr más de una vez:
 * 1. completa `serialNormalized` (salvo repetidos dentro del mismo producto, que se informan);
 * 2. cambia el índice único global por uno por producto;
 * 3. reconstruye los eventos de ingreso y de asignación que falten, marcados como reconstruidos.
 */
export async function migrateSerialHistory() {
    await connectDB();

    const raw = await InventoryItemModel.find({ serialNumber: { $type: "string", $ne: "" } })
        .select("productId serialNumber serialNormalized purchaseId saleId createdAt")
        .lean<LeanItem[]>();

    const items: BackfillItem[] = raw.map((item) => ({
        id: String(item._id),
        productId: String(item.productId),
        serialNumber: item.serialNumber,
        serialNormalized: item.serialNormalized ?? null,
        purchaseId: item.purchaseId ? String(item.purchaseId) : null,
        saleId: item.saleId ? String(item.saleId) : null,
        createdAt: item.createdAt,
    }));

    // 1. Serial normalizado
    const { updates, conflicts } = planNormalization(items);
    if (updates.length > 0) {
        await InventoryItemModel.bulkWrite(
            updates.map((u) => ({
                updateOne: { filter: { _id: u.id }, update: { $set: { serialNormalized: u.serialNormalized } } },
            })),
        );
    }

    // 2. Índices: sacar el único global y crear los nuevos (con repetidos el único por producto
    // no se puede crear, pero los repetidos quedan sin serialNormalized y el índice es parcial)
    if (await legacyIndexExists()) {
        await InventoryItemModel.collection.dropIndex(LEGACY_UNIQUE_INDEX);
    }
    await InventoryItemModel.createIndexes();
    await SerialEventModel.createIndexes();

    // 3. Historial reconstruido
    const purchaseIds = [...new Set(items.map((i) => i.purchaseId).filter(Boolean))] as string[];
    const orderIds = [...new Set(items.map((i) => i.saleId).filter(Boolean))] as string[];

    const [existing, purchases, orders] = await Promise.all([
        SerialEventModel.find({ inventoryItemId: { $in: items.map((i) => i.id) }, type: { $in: ["received", "allocated"] } })
            .select("inventoryItemId type orderId")
            .lean<{ inventoryItemId: unknown; type: string; orderId?: unknown }[]>(),
        PurchaseModel.find({ _id: { $in: purchaseIds } })
            .select("receivedAt")
            .lean<{ _id: unknown; receivedAt?: Date | null }[]>(),
        OrderModel.find({ _id: { $in: orderIds } })
            .select("inventoryAllocatedAt createdAt")
            .lean<{ _id: unknown; inventoryAllocatedAt?: Date | null; createdAt: Date }[]>(),
    ]);

    const events = planReconstructedEvents(
        items,
        existing.map((e) => ({
            inventoryItemId: String(e.inventoryItemId),
            type: e.type,
            orderId: e.orderId ? String(e.orderId) : null,
        })),
        new Map(purchases.map((p) => [String(p._id), p.receivedAt ?? null])),
        new Map(orders.map((o) => [String(o._id), o.inventoryAllocatedAt ?? o.createdAt])),
    );

    if (events.length > 0) {
        await SerialEventModel.insertMany(
            events.map((e) => ({ ...e, actor: "", note: "", reconstructed: true })),
        );
    }

    return {
        serials: items.length,
        normalized: updates.length,
        reconstructedEvents: events.length,
        conflicts,
    };
}
