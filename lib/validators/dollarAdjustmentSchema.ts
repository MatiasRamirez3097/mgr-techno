import { z } from "zod";
import { DOLLAR_ADJUSTMENT_BATCH, DOLLAR_AUTO_MODES } from "@/lib/dollarAdjustment";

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
    automation: z
        .object({
            mode: z.enum(DOLLAR_AUTO_MODES),
            minPercent: z.number().min(0.5, "La variación mínima tiene que ser de 0,5% o más").max(50),
            maxPercent: z.number().min(1).max(100),
        })
        .refine((a) => a.maxPercent > a.minPercent, {
            message: "El freno tiene que ser mayor que la variación mínima",
        }),
    categories: z.array(z.object({ id: objectId, dollarAdjust: z.boolean().nullable() })).max(2000),
    products: z.array(z.object({ id: objectId, dollarAdjust: z.boolean().nullable() })).max(1000),
});
