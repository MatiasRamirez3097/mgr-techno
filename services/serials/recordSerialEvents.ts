import type { ClientSession, Types } from "mongoose";
import { InventoryItemModel } from "@/models/InventoryItem";
import { SerialEventModel } from "@/models/SerialEvent";
import type { SerialEventType } from "@/lib/inventory/serial";

type Id = Types.ObjectId | string;

type SerialItem = { _id: Id; productId: Id; serialNumber?: string | null };

type EventData = {
    type: SerialEventType;
    orderId?: Id | null;
    purchaseId?: Id | null;
    rmaId?: Id | null;
    actor?: string;
    note?: string;
    at?: Date;
};

/**
 * Registra un evento por cada unidad con serial (las de lote se ignoran). Se llama dentro
 * de la transacción que hace el movimiento, así el historial no queda desfasado.
 */
export async function recordSerialEvents(items: SerialItem[], data: EventData, session?: ClientSession) {
    const at = data.at ?? new Date();
    const docs = items
        .filter((item) => item.serialNumber)
        .map((item) => ({
            inventoryItemId: item._id,
            productId: item.productId,
            serialNumber: item.serialNumber,
            type: data.type,
            orderId: data.orderId ?? null,
            purchaseId: data.purchaseId ?? null,
            rmaId: data.rmaId ?? null,
            actor: data.actor ?? "",
            note: data.note ?? "",
            at,
        }));
    if (docs.length === 0) return;
    await SerialEventModel.insertMany(docs, { session });
}

/** Igual que recordSerialEvents, pero a partir de ids de InventoryItem. */
export async function recordSerialEventsByIds(ids: Id[], data: EventData, session?: ClientSession) {
    if (ids.length === 0) return;
    const items = await InventoryItemModel.find({ _id: { $in: ids }, serialNumber: { $type: "string" } })
        .select("_id productId serialNumber")
        .session(session ?? null)
        .lean<SerialItem[]>();
    await recordSerialEvents(items, data, session);
}
