import { connectDB } from "@/lib/mongodb";
import { normalizeSerial, SERIAL_PREFIX_MIN_LENGTH } from "@/lib/inventory/serial";
import { InventoryItemModel } from "@/models/InventoryItem";
import { OrderModel } from "@/models/Order";
import type { SerialStatus, SerialSummaryDTO } from "@/types/shared/serial";

const LIMIT = 50;

type LeanSerial = {
    _id: unknown;
    serialNumber: string;
    status: SerialStatus;
    productId: { _id: unknown; name?: string } | null;
    saleId?: unknown;
    updatedAt: Date;
};

function toSummary(item: LeanSerial): SerialSummaryDTO {
    return {
        id: String(item._id),
        serialNumber: item.serialNumber,
        status: item.status,
        productId: String(item.productId?._id ?? ""),
        productName: item.productId?.name ?? "Producto eliminado",
        orderId: item.saleId ? String(item.saleId) : null,
        updatedAt: item.updatedAt.toISOString(),
    };
}

async function findSerials(filter: Record<string, unknown>) {
    const items = await InventoryItemModel.find({ serialNumber: { $type: "string", $ne: "" }, ...filter })
        .select("serialNumber status productId saleId updatedAt")
        .populate("productId", "name")
        .sort({ updatedAt: -1 })
        .limit(LIMIT)
        .lean<LeanSerial[]>();
    return items.map(toSummary);
}

/**
 * Busca por serial: exacto (normalizado) y, desde 4 caracteres, también por prefijo.
 * Los seriales sin migrar (sin `serialNormalized`) se encuentran sólo por coincidencia exacta.
 */
export async function searchSerials(query: string): Promise<SerialSummaryDTO[]> {
    const normalized = normalizeSerial(query);
    if (!normalized) return [];
    await connectDB();

    const bySerial =
        normalized.length >= SERIAL_PREFIX_MIN_LENGTH
            ? { serialNormalized: { $regex: `^${normalized}` } }
            : { serialNormalized: normalized };

    const results = await findSerials({ $or: [bySerial, { serialNumber: query.trim() }] });
    // Coincidencia exacta primero
    return results.sort(
        (a, b) =>
            Number(normalizeSerial(b.serialNumber) === normalized) - Number(normalizeSerial(a.serialNumber) === normalized),
    );
}

/** Seriales de un producto (en stock, vendidos, defectuosos). */
export async function getProductSerials(productId: string) {
    await connectDB();
    return findSerials({ productId });
}

/** Seriales vendidos a un cliente (por sus pedidos). */
export async function getCustomerSerials(customerId: string) {
    await connectDB();
    const orderIds = await OrderModel.find({ customerId }).distinct("_id");
    if (orderIds.length === 0) return [];
    return findSerials({ saleId: { $in: orderIds } });
}
