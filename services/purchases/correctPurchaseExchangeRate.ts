import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { buildLotCost } from "@/lib/inventory/lotCost";
import { correctExchangeRateSchema } from "@/lib/validators/purchaseSchema";
import { InventoryItemModel } from "@/models/InventoryItem";
import { PurchaseModel } from "@/models/Purchase";

/**
 * Corrige la cotización de una compra en USD ya recibida (total o parcialmente) y recalcula el
 * costo en pesos de todo lo que entró con ella, incluidas las unidades ya vendidas.
 */
export async function correctPurchaseExchangeRate(id: string, data: unknown) {
    if (!mongoose.isValidObjectId(id)) throw new BusinessError("Compra no encontrada", 404);
    const parsed = correctExchangeRateSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Cotización inválida", 400);
    const { exchangeRate } = parsed.data;
    await connectDB();

    const session = await mongoose.startSession();
    try {
        let updatedLots = 0;
        await session.withTransaction(async () => {
            const purchase = await PurchaseModel.findById(id).session(session);
            if (!purchase) throw new BusinessError("Compra no encontrada", 404);
            if (purchase.currency !== "USD") throw new BusinessError("La compra no está en dólares", 400);
            if (!["received", "partially_received"].includes(purchase.status)) {
                throw new BusinessError("Sólo se corrige así la cotización de una compra ya recibida", 400);
            }

            // costPurchaseId: lotes sumados por conteo que tomaron el costo de esta compra
            const lots = await InventoryItemModel.find({
                $or: [{ purchaseId: purchase._id }, { costPurchaseId: purchase._id }],
                unitCost: { $gt: 0 },
            })
                .select("costCurrency originalUnitCost")
                .session(session)
                .lean<{ _id: mongoose.Types.ObjectId; costCurrency?: string; originalUnitCost?: number }[]>();
            if (lots.some((l) => l.costCurrency !== "USD" || l.originalUnitCost == null)) {
                throw new BusinessError(
                    "El inventario de esta compra todavía no tiene el costo en dólares: corré antes el script de costos",
                    409,
                );
            }

            purchase.exchangeRate = exchangeRate;
            await purchase.save({ session });
            if (lots.length > 0) {
                await InventoryItemModel.bulkWrite(
                    lots.map((l) => ({
                        updateOne: {
                            filter: { _id: l._id },
                            update: { $set: buildLotCost(l.originalUnitCost!, { currency: "USD", exchangeRate }) },
                        },
                    })),
                    { session },
                );
            }
            updatedLots = lots.length;
        });
        return { exchangeRate, updatedLots };
    } finally {
        await session.endSession();
    }
}
