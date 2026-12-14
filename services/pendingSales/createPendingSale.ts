import mongoose from "mongoose";

import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { mapPendingSaleToDTO } from "@/lib/mappers/pendingSaleMapper";
import { normalizeScanCode } from "@/lib/scan/productCode";
import { createPendingSaleSchema } from "@/lib/validators/pendingSaleSchema";
import { ProductModel } from "@/models";
import { PendingSaleModel } from "@/models/PendingSale";
import type { PendingSaleDoc } from "@/types/backend/pendingSale";
import { updateProductStock } from "@/services/products/updateProductStock";
import { findDuplicateSerials, normalizeSerial } from "@/lib/inventory/serial";
import { InventoryItemModel } from "@/models/InventoryItem";

/**
 * Busca las unidades de los seriales escaneados: tienen que ser del producto, estar en stock
 * y no estar ya en otra venta pendiente. Devuelve el serial tal como está cargado.
 */
async function resolveScannedSerials(productId: string, serialNumbers: string[], session: mongoose.ClientSession) {
    if (serialNumbers.length === 0) return [];
    const [duplicate] = findDuplicateSerials(serialNumbers);
    if (duplicate) throw new BusinessError(`El serial "${duplicate}" está repetido`, 400);

    const serials = [];
    for (const raw of serialNumbers) {
        const item = await InventoryItemModel.findOne({ productId, serialNormalized: normalizeSerial(raw) })
            .select("serialNumber status")
            .session(session)
            .lean<{ _id: mongoose.Types.ObjectId; serialNumber: string; status: string } | null>();
        if (!item) throw new BusinessError(`El serial "${raw}" no está cargado en este producto`, 400);
        if (item.status !== "available") throw new BusinessError(`El serial "${item.serialNumber}" no está en stock`, 409);

        const taken = await PendingSaleModel.exists({ status: "pending", "serials.inventoryItemId": item._id }).session(session);
        if (taken) throw new BusinessError(`El serial "${item.serialNumber}" ya está en otra venta pendiente`, 409);

        serials.push({ inventoryItemId: item._id, serialNumber: item.serialNumber });
    }
    return serials;
}

/**
 * Registra una venta escaneada pendiente de formalizar y reserva su stock
 * (available−, reserved+), igual que al crear un pedido.
 */
export async function createPendingSale(data: unknown, createdBy: string) {
    const parsed = createPendingSaleSchema.safeParse(data);
    if (!parsed.success) {
        const serialIssue = parsed.error.issues.find((i) => i.path[0] === "serialNumbers");
        throw new BusinessError(serialIssue?.message ?? "Datos inválidos para registrar la venta", 400);
    }
    const { productId, quantity, scannedCode, notes, serialNumbers } = parsed.data;

    await connectDB();
    const session = await mongoose.startSession();

    try {
        let created: PendingSaleDoc | undefined;
        await session.withTransaction(async () => {
            const product = await ProductModel.findById(productId)
                .select("name type hasSerialNumber")
                .session(session)
                .lean<{ name: string; type?: string; hasSerialNumber?: boolean }>();

            if (!product) throw new BusinessError("Producto no encontrado", 404);
            // Los combos reservan según sus componentes actuales; si cambian antes de
            // formalizar, la liberación no coincidiría. Se cargan como pedido normal.
            if (product.type === "bundle") {
                throw new BusinessError(
                    "Los combos no se pueden registrar por escaneo; cargalos como pedido",
                    400,
                );
            }

            if (serialNumbers.length > 0 && !product.hasSerialNumber) {
                throw new BusinessError("Este producto no lleva número de serie", 400);
            }
            const serials = await resolveScannedSerials(productId, serialNumbers, session);

            await updateProductStock(productId, -quantity, quantity, session);

            const [doc] = await PendingSaleModel.create(
                [
                    {
                        productId,
                        productName: product.name,
                        quantity,
                        scannedCode: normalizeScanCode(scannedCode),
                        notes,
                        serials,
                        createdBy,
                    },
                ],
                { session },
            );
            created = doc.toObject() as PendingSaleDoc;
        });

        return mapPendingSaleToDTO(created!);
    } finally {
        await session.endSession();
    }
}
