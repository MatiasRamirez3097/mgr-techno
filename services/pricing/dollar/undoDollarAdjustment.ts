import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { DOLLAR_ADJUSTMENT_BATCH, samePrices, type PricePair } from "@/lib/dollarAdjustment";
import { BusinessError, isBusinessError } from "@/lib/errors/BusinessError";
import { undoDollarAdjustmentSchema } from "@/lib/validators/dollarAdjustmentSchema";
import { StoreSettingsModel } from "@/models/StoreSettings";
import { PriceAdjustmentModel } from "@/models/PriceAdjustment";
import { ProductModel } from "@/models/Product";
import { setAdjustedPrice } from "./setAdjustedPrice";

interface AdjustmentLean {
    undoneAt?: Date | null;
    items: { productId: Types.ObjectId; before: PricePair; after: PricePair; undo?: string | null }[];
}

/**
 * Vuelve atrás un ajuste, en orden inverso y de a tandas (`remaining` > 0 = hay que volver a
 * llamar). Los precios que se tocaron después no se cambian. Si el modo automático estaba
 * aplicando solo, pasa a sólo avisar: si no, volvería a subir lo que se acaba de deshacer.
 */
export async function undoDollarAdjustment(
    data: unknown,
    actor: string,
): Promise<{ undone: number; skipped: number; remaining: number; automationPaused: boolean }> {
    const parsed = undoDollarAdjustmentSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError("Ajuste inválido", 400);

    await connectDB();
    const adjustment = await PriceAdjustmentModel.findById(parsed.data.id).lean<AdjustmentLean>();
    if (!adjustment) throw new BusinessError("Ajuste no encontrado", 404);
    if (adjustment.undoneAt) throw new BusinessError("Este ajuste ya se deshizo");

    const paused = await StoreSettingsModel.updateOne(
        { _id: "store", dollarAutoMode: "apply" },
        { $set: { dollarAutoMode: "notify" } },
    );

    const pending = adjustment.items.map((item, index) => ({ ...item, index })).filter((i) => !i.undo).reverse();
    const batch = pending.slice(0, DOLLAR_ADJUSTMENT_BATCH);
    let undone = 0;
    for (const item of batch) {
        const product = await ProductModel.findById(item.productId, { type: 1, regularPrice: 1, salePrice: 1 }).lean<{
            type?: string;
            regularPrice: number;
            salePrice?: number | null;
        }>();
        const isBundle = product?.type === "bundle";
        // En un combo el precio normal depende de sus componentes: sólo se compara la oferta
        const untouched =
            product &&
            samePrices(isBundle ? { ...product, regularPrice: item.after.regularPrice } : product, item.after);
        let done = false;
        if (untouched) {
            try {
                await setAdjustedPrice(String(item.productId), isBundle, item.after, item.before);
                done = true;
            } catch (err) {
                // Un combo tocado después puede impedirlo: ese precio queda como está
                if (!isBusinessError(err) && !(err instanceof Error && err.name === "ValidationError")) throw err;
            }
        }
        if (done) undone++;
        await PriceAdjustmentModel.updateOne(
            { _id: parsed.data.id },
            { $set: { [`items.${item.index}.undo`]: done ? "done" : "skipped" } },
        );
    }

    const remaining = pending.length - batch.length;
    if (remaining === 0) {
        await PriceAdjustmentModel.updateOne(
            { _id: parsed.data.id },
            { $set: { undoneAt: new Date(), undoneBy: actor } },
        );
    }
    return { undone, skipped: batch.length - undone, remaining, automationPaused: paused.modifiedCount > 0 };
}
