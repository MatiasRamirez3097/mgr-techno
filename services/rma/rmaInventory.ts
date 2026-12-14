import type { ClientSession, Types } from "mongoose";
import { BusinessError } from "@/lib/errors/BusinessError";
import type { RmaUnitDestination } from "@/lib/rma/rma";
import { InventoryItemModel } from "@/models/InventoryItem";
import { ProductModel } from "@/models/Product";
import { updateProductStock } from "@/services/products/updateProductStock";
import { recordSerialEvents } from "@/services/serials/recordSerialEvents";

type CaseRef = { _id: Types.ObjectId; inventoryItemId?: Types.ObjectId | null; issue: string };
type ItemDoc = { _id: Types.ObjectId; productId: Types.ObjectId; serialNumber?: string; status: string };

async function findItem(rma: CaseRef, session: ClientSession) {
    if (!rma.inventoryItemId) return null;
    return InventoryItemModel.findById(rma.inventoryItemId)
        .select("productId serialNumber status")
        .session(session)
        .lean<ItemDoc | null>();
}

/**
 * La unidad vendida entra al local por el caso: pasa a "rma". Si la unidad no figura como
 * vendida (por ejemplo, era de stock) no se toca.
 */
export async function receiveRmaUnit(rma: CaseRef, actor: string, session: ClientSession) {
    const item = await findItem(rma, session);
    if (!item || item.status !== "sold") return;
    await InventoryItemModel.updateOne({ _id: item._id, status: "sold" }, { $set: { status: "rma" } }, { session });
    await recordSerialEvents([item], { type: "rma_received", rmaId: rma._id, actor }, session);
}

/** Al resolver o cancelar: la unidad sale del estado "rma" hacia su destino. */
export async function releaseRmaUnit(
    rma: CaseRef,
    destination: RmaUnitDestination,
    actor: string,
    session: ClientSession,
) {
    const item = await findItem(rma, session);
    if (!item || item.status !== "rma") return;

    if (destination === "customer") {
        await InventoryItemModel.updateOne({ _id: item._id }, { $set: { status: "sold" } }, { session });
        await recordSerialEvents([item], { type: "rma_returned", rmaId: rma._id, actor }, session);
        return;
    }

    if (destination === "defective") {
        await InventoryItemModel.updateOne(
            { _id: item._id },
            { $set: { status: "defective", defectDescription: rma.issue } },
            { session },
        );
        await recordSerialEvents([item], { type: "rma_defective", rmaId: rma._id, actor }, session);
        return;
    }

    if (destination === "stock") {
        // Vuelve a la venta: deja de estar asociada al pedido (el historial lo conserva)
        await InventoryItemModel.updateOne(
            { _id: item._id },
            { $set: { status: "available", saleId: null } },
            { session },
        );
        await updateProductStock(String(item.productId), 1, 0, session);
        await ProductModel.updateOne({ _id: item.productId }, { $inc: { totalStock: 1 } }, { session });
        await recordSerialEvents([item], { type: "rma_to_stock", rmaId: rma._id, actor }, session);
        return;
    }

    throw new BusinessError("Destino de la unidad inválido", 400);
}
