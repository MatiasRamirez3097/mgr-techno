import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "ID inválido");
const serial = z.string().trim().min(1, "El serial no puede estar vacío").max(100, "Serial demasiado largo");

export const editSerialSchema = z.object({
    serialNumber: serial,
});

export const setSerialConditionSchema = z.object({
    defective: z.boolean(),
    reason: z.string().trim().max(500).optional().default(""),
});

export const registerSerialsSchema = z.object({
    productId: objectId,
    serials: z.array(serial).min(1, "Cargá al menos un serial").max(200),
});
