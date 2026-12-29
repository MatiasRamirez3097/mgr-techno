import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { applyDollarAdjustmentSchema } from "@/lib/validators/dollarAdjustmentSchema";
import { PriceAdjustmentModel } from "@/models/PriceAdjustment";
import { computeDollarAdjustments } from "./computeDollarAdjustments";
import { setAdjustedPrice } from "./setAdjustedPrice";

export interface ApplyDollarAdjustmentResult {
    adjustmentId: string | null;
    updated: number;
    errors: { name: string; error: string }[];
}

/**
 * Aplica el ajuste por dólar a los productos elegidos. Los precios se recalculan acá: del
 * navegador sólo llegan los productos y el dólar que se vio, que tiene que seguir siendo el mismo.
 */
export async function applyDollarAdjustment(data: unknown, actor: string): Promise<ApplyDollarAdjustmentResult> {
    const parsed = applyDollarAdjustmentSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);

    await connectDB();
    const { rate, adjustments } = await computeDollarAdjustments();
    if (!rate) throw new BusinessError("No se pudo obtener la cotización de las 17 hs", 503);
    if (rate.rate !== parsed.data.rate) {
        throw new BusinessError("La cotización cambió desde que abriste la página: recargá y revisá los precios");
    }

    const { adjustmentId } = parsed.data;
    if (adjustmentId && !(await PriceAdjustmentModel.exists({ _id: adjustmentId, undoneAt: null }))) {
        throw new BusinessError("Ese ajuste ya se deshizo: recargá la página");
    }

    const selected = new Set(parsed.data.productIds);
    const result: ApplyDollarAdjustmentResult = {
        adjustmentId: adjustmentId ?? null,
        updated: 0,
        errors: [],
    };
    for (const { product, isBundle, current, next } of adjustments) {
        const productId = product._id.toString();
        if (!selected.has(productId)) continue;
        try {
            await setAdjustedPrice(productId, isBundle, current, next);
        } catch (err) {
            result.errors.push({ name: product.name, error: err instanceof Error ? err.message : "Error al ajustar" });
            continue;
        }
        // Se anota uno por uno: si el pedido se corta, lo ya aplicado se puede deshacer
        const item = { productId: product._id, name: product.name, before: current, after: next };
        if (result.adjustmentId) {
            await PriceAdjustmentModel.updateOne(
                { _id: result.adjustmentId, undoneAt: null },
                { $push: { items: item } },
            );
        } else {
            const created = await PriceAdjustmentModel.create({
                rate: rate.rate,
                rateDate: rate.date,
                actor,
                items: [item],
            });
            result.adjustmentId = created._id.toString();
        }
        result.updated++;
    }
    return result;
}
