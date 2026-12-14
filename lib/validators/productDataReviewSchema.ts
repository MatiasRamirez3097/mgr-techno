import { z } from "zod";
import { PRODUCT_DATA_FIELDS } from "@/lib/productDataReview/fields";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Id de producto inválido");

// Topes generosos: un gabinete grande ronda 60 cm y 15 kg; más que esto es un error de unidad
const centimeters = z.number().positive().max(300);

/** Lo que manda la tarea programada (tools/product-data-review) por cada producto investigado. */
export const productDataProposalSchema = z.object({
    productId: objectId,
    weight: z.number().positive().max(100).optional(),
    dimensions: z.object({ length: centimeters, width: centimeters, height: centimeters }).optional(),
    gtin: z
        .string()
        .trim()
        .regex(/^\d{8}$|^\d{12,14}$/, "El GTIN tiene 8, 12, 13 o 14 dígitos")
        .optional(),
    mpn: z.string().trim().min(2).max(80).optional(),
    brand: z.string().trim().min(1).max(80).optional(),
    confidence: z.enum(["high", "medium", "low"]),
    notes: z.string().trim().max(2000).default(""),
    sources: z
        .array(z.object({ url: z.url(), note: z.string().trim().max(300).default("") }))
        .max(10)
        .default([]),
});

export const submitProductDataReviewsSchema = z.object({
    reviews: z.array(productDataProposalSchema).min(1).max(50),
});

/** Lo que elige el admin al resolver una propuesta. */
export const resolveProductDataReviewSchema = z.discriminatedUnion("action", [
    z.object({
        action: z.literal("apply"),
        decisions: z.partialRecord(z.enum(PRODUCT_DATA_FIELDS), z.enum(["new", "keep"])).default({}),
    }),
    z.object({ action: z.literal("reject") }),
]);

export type ProductDataProposalInput = z.infer<typeof productDataProposalSchema>;
export type ResolveProductDataReviewInput = z.infer<typeof resolveProductDataReviewSchema>;
