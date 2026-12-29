import mongoose from "mongoose";
import { PurchaseModel } from "@/models/Purchase";
import { ProductModel } from "@/models/Product";
import { InventoryItemModel } from "@/models/InventoryItem";
import { connectDB } from "@/lib/mongodb";
import { receivePurchaseBodySchema } from "@/lib/validators/purchaseSchema";
import { recalculateBundlesForProducts } from "../products/recalculateBundlesStock";
import { buildLotCost } from "@/lib/inventory/lotCost";
import { hasValidUsdRate } from "@/lib/purchases/usdRate";
import { findDuplicateSerials, normalizeSerial } from "@/lib/inventory/serial";
import { recordSerialEvents } from "@/services/serials/recordSerialEvents";

export async function receivePurchase(purchaseId: string, data: unknown, actor = "") {
    await connectDB();

    const validatedData = receivePurchaseBodySchema.parse(data);

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const purchase =
            await PurchaseModel.findById(purchaseId).session(session);

        if (!purchase) {
            throw new Error("Compra no encontrada");
        }

        if (purchase.status === "received") {
            throw new Error("La compra ya fue recepcionada en su totalidad");
        }

        if (purchase.status === "cancelled") {
            throw new Error("No se puede recepcionar una compra cancelada");
        }

        if (purchase.status === "draft") {
            throw new Error("La compra debe estar confirmada antes de recepcionarse");
        }

        if (purchase.status !== "confirmed" && purchase.status !== "partially_received") {
            throw new Error(`Estado de compra inválido para recepcionar: ${purchase.status}`);
        }

        // El inventario guarda el costo en pesos: sin cotización real no se puede convertir
        if (!hasValidUsdRate(purchase)) {
            throw new Error("La compra está en dólares y no tiene cotización: corregila antes de recepcionar");
        }

        // Mapear items de la compra por productId
        type PurchaseItemDoc = (typeof purchase.items)[number];
        const purchaseItemMap = new Map<string, PurchaseItemDoc>();
        for (const pi of purchase.items) {
            purchaseItemMap.set(pi.productId.toString(), pi);
        }

        // Seriales: únicos por producto (comparando normalizados). Si el mismo serial ya está
        // cargado en otro producto se avisa, pero no se bloquea.
        const serialsByProduct = new Map<string, string[]>();
        for (const item of validatedData.items) {
            if (item.quantity <= 0 || !item.serials) continue;
            const clean = item.serials.map((s) => s.trim()).filter(Boolean);
            serialsByProduct.set(item.productId, [...(serialsByProduct.get(item.productId) ?? []), ...clean]);
        }

        for (const serials of serialsByProduct.values()) {
            const [duplicate] = findDuplicateSerials(serials);
            if (duplicate) {
                throw new Error(`El número de serie "${duplicate}" está repetido en los datos ingresados`);
            }
        }

        const warnings: string[] = [];
        const allNormalized = [...serialsByProduct.values()].flat().map(normalizeSerial).filter(Boolean);
        if (allNormalized.length > 0) {
            const existing = await InventoryItemModel.find({ serialNormalized: { $in: allNormalized } })
                .select("productId serialNumber serialNormalized")
                .populate("productId", "name")
                .session(session)
                .lean<{ productId: { _id: unknown; name?: string } | null; serialNumber: string; serialNormalized: string }[]>();

            for (const [productId, serials] of serialsByProduct) {
                const normalized = new Set(serials.map(normalizeSerial));
                for (const found of existing) {
                    if (!normalized.has(found.serialNormalized)) continue;
                    if (String(found.productId?._id) === productId) {
                        throw new Error(`El número de serie "${found.serialNumber}" ya existe en el inventario de este producto`);
                    }
                    warnings.push(
                        `El serial "${found.serialNumber}" también está cargado en "${found.productId?.name ?? "otro producto"}"`,
                    );
                }
            }
        }

        // Traer productos de la base de datos
        const productIds = validatedData.items.map((i) => i.productId);
        const products = await ProductModel.find({
            _id: { $in: productIds },
        }).session(session);

        const productMap = new Map(products.map((p) => [p._id.toString(), p]));

        const itemsToInsert: Record<string, unknown>[] = [];
        let totalQuantityToReceive = 0;

        for (const item of validatedData.items) {
            if (item.quantity <= 0) continue; // Sin recepción para este item en esta tanda

            const purchaseItem = purchaseItemMap.get(item.productId);
            if (!purchaseItem) {
                throw new Error("Uno o más productos no pertenecen a la compra");
            }

            const currentReceived = purchaseItem.receivedQuantity || 0;
            const pendingQty = purchaseItem.quantity - currentReceived;

            if (item.quantity > pendingQty) {
                throw new Error(
                    `Cantidad a recibir (${item.quantity}) para "${purchaseItem.name}" supera el saldo pendiente (${pendingQty})`,
                );
            }

            const product = productMap.get(item.productId);
            if (!product) {
                throw new Error(`Producto "${purchaseItem.name}" no encontrado en catálogo`);
            }

            totalQuantityToReceive += item.quantity;

            // Outlet
            if (product.isOutlet) {
                if (product.hasSerialNumber) {
                    const cleanSerials = (item.serials || []).map((s) => s.trim()).filter(Boolean);
                    if (cleanSerials.length !== item.quantity) {
                        throw new Error(
                            `Faltan números de serie para las ${item.quantity} unidades de Outlet de "${product.name}".`,
                        );
                    }
                }

                for (let i = 0; i < item.quantity; i++) {
                    const defect =
                        item.defects && item.defects[i] && item.defects[i].trim()
                            ? item.defects[i].trim()
                            : "Sin detalle de falla especificado";

                    const serial =
                        item.serials && item.serials[i] && item.serials[i].trim()
                            ? item.serials[i].trim()
                            : undefined;

                    itemsToInsert.push({
                        productId: item.productId,
                        purchaseId,
                        serialNumber: serial,
                        serialNormalized: serial ? normalizeSerial(serial) : undefined,
                        status: "available",
                        quantity: 1,
                        remainingQuantity: 1,
                        defectDescription: defect,
                        ...buildLotCost(purchaseItem.unitCost, purchase),
                    });
                }
            } else if (product.hasSerialNumber) {
                // Producto normal con número de serie
                const cleanSerials = (item.serials || []).map((s) => s.trim()).filter(Boolean);
                if (cleanSerials.length !== item.quantity) {
                    throw new Error(
                        `Se esperaban ${item.quantity} números de serie para "${product.name}", pero se recibieron ${cleanSerials.length}`,
                    );
                }

                for (const serial of cleanSerials) {
                    itemsToInsert.push({
                        productId: item.productId,
                        serialNumber: serial,
                        serialNormalized: normalizeSerial(serial),
                        purchaseId,
                        status: "available",
                        quantity: 1,
                        remainingQuantity: 1,
                        ...buildLotCost(purchaseItem.unitCost, purchase),
                    });
                }
            } else {
                // Producto por lote (sin serial)
                itemsToInsert.push({
                    productId: item.productId,
                    purchaseId,
                    status: "available",
                    quantity: item.quantity,
                    remainingQuantity: item.quantity,
                    ...buildLotCost(purchaseItem.unitCost, purchase),
                });
            }

            // Actualizar stock del producto
            const previousAvailableStock = product.availableStock ?? 0;
            product.availableStock = (product.availableStock ?? 0) + item.quantity;
            product.totalStock = (product.totalStock ?? 0) + item.quantity;
            product.isAvailable = product.availableStock > 0;

            const stockRecovered =
                previousAvailableStock === 0 && product.availableStock > 0;

            if (stockRecovered && product.status === "publish") {
                product.status = "pending_review";
            }

            await product.save({ session });

            // Registrar cantidad recibida acumulada en el item de compra
            purchaseItem.receivedQuantity = currentReceived + item.quantity;
        }

        if (totalQuantityToReceive === 0) {
            throw new Error("Debe ingresar al menos una unidad para recepcionar");
        }

        // Recalcular stock y estado (pending_review si recuperan stock) de todos los combos compuestos por estos productos
        await recalculateBundlesForProducts(productIds, session);

        const createdInventoryItems = await InventoryItemModel.insertMany(
            itemsToInsert,
            { session },
        );

        // Determinar si la compra quedó completa o parcialmente recibida
        const allReceived = purchase.items.every(
            (pi: PurchaseItemDoc) => (pi.receivedQuantity || 0) >= pi.quantity,
        );

        purchase.status = allReceived ? "received" : "partially_received";
        purchase.receivedAt = new Date();
        purchase.markModified("items");
        await purchase.save({ session });

        await recordSerialEvents(
            createdInventoryItems,
            { type: "received", purchaseId: purchase._id, actor, at: purchase.receivedAt },
            session,
        );

        await session.commitTransaction();
        return { items: createdInventoryItems, warnings };
    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        session.endSession();
    }
}
