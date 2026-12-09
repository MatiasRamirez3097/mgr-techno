import { z } from "zod";

const text = (max = 120) => z.string().trim().max(max);
// Medidas en cm, peso en kg: límites generosos, sólo para frenar errores de tipeo
const measure = (label: string, max: number) =>
    z.number({ error: `${label} inválido` }).positive(`${label} debe ser mayor a 0`).max(max, `${label} demasiado grande`);

export const andreaniLabelSchema = z
    .object({
        package: z.object({
            kilos: measure("Peso", 1000),
            largo: measure("Largo", 500),
            ancho: measure("Ancho", 500),
            alto: measure("Alto", 500),
        }),
        declaredValue: z.number().min(0, "El valor declarado no puede ser negativo"),
        destinationType: z.enum(["home", "branch"]),
        branchId: text(20),
        address: z.object({
            postcode: text(10),
            street: text(),
            number: text(10),
            city: text(),
            region: text(),
            extra: text(),
        }),
        recipient: z.object({
            fullName: text(),
            email: z.union([z.literal(""), z.string().trim().email("El email del destinatario no es válido")]),
            documentType: text(10),
            documentNumber: text(20),
            phone: text(30),
        }),
    })
    .refine((d) => d.destinationType !== "branch" || d.branchId.length > 0, {
        message: "Indicá la sucursal de destino",
        path: ["branchId"],
    });

// Etiqueta hecha por fuera del sistema: el número de envío es opcional
export const andreaniManualLabelSchema = z.object({
    shipmentNumber: text(40)
        .regex(/^[\w-]*$/, "El número de envío sólo puede tener letras, números y guiones")
        .optional()
        .default(""),
});
