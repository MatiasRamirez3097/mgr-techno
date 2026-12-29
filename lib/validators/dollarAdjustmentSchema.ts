import { z } from "zod";
import { DOLLAR_ADJUSTMENT_BATCH } from "@/lib/dollarAdjustment";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "ID inválido");

export const applyDollarAdjustmentSchema = z.object({
    // El dólar que se vio en pantalla: si cambió, hay que revisar de nuevo
    rate: z.number().gt(1, "Cotización inválida"),
    productIds: z.array(objectId).min(1, "No hay productos para ajustar").max(DOLLAR_ADJUSTMENT_BATCH),
    // Para sumar los productos a un ajuste que se aplica en varias tandas
    adjustmentId: objectId.optional().nullable(),
});

export const undoDollarAdjustmentSchema = z.object({ id: objectId });

export const dollarSettingsSchema = z.object({
    general: z.boolean(),
    categories: z.array(z.object({ id: objectId, dollarAdjust: z.boolean().nullable() })).max(2000),
    products: z.array(z.object({ id: objectId, dollarAdjust: z.boolean().nullable() })).max(1000),
});
