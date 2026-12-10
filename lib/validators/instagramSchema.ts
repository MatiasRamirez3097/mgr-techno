import { z } from "zod";
import { MAX_CAPTION_LENGTH, MAX_HASHTAGS, dedupeHashtags, normalizeHashtag } from "@/lib/instagram/caption";
import { MAX_DM_BYTES, MAX_PUBLIC_REPLY_LENGTH } from "@/lib/instagram/commentReply";
import {
    MAX_STORIES_INTERVAL_MINUTES,
    MIN_STORIES_INTERVAL_MINUTES,
    TIME_PATTERN,
} from "@/lib/instagram/storySchedule";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "ID inválido");

const hashtagList = z
    .array(z.string().max(100))
    .max(MAX_HASHTAGS, `Como mucho ${MAX_HASHTAGS} hashtags`)
    .transform((tags) => dedupeHashtags(tags.map(normalizeHashtag)));

const template = z
    .string()
    .trim()
    .min(1, "La plantilla no puede quedar vacía")
    .max(MAX_CAPTION_LENGTH, `La plantilla no puede superar los ${MAX_CAPTION_LENGTH} caracteres`);

// El DM final se recorta a 1000 bytes; la plantilla sola no debería pasar de eso
const dmTemplate = z
    .string()
    .trim()
    .min(1, "La plantilla del mensaje no puede quedar vacía")
    .max(MAX_DM_BYTES, `La plantilla del mensaje no puede superar los ${MAX_DM_BYTES} caracteres`);

export const instagramSettingsSchema = z
    .object({
        keyword: z
            .string()
            .trim()
            .min(2, "La palabra tiene que tener al menos 2 letras")
            .max(30)
            .regex(/^[\p{L}\p{N}]+$/u, "La palabra tiene que ser una sola, sin espacios ni signos"),
        productCaptionTemplate: template,
        dailyDealCaptionTemplate: template,
        defaultHashtags: hashtagList,
        categoryHashtags: z
            .array(z.object({ categoryId: objectId, hashtags: hashtagList }))
            .max(200)
            .transform((rows) => rows.filter((r) => r.hashtags.length > 0)),
        brandHashtags: z.boolean(),
        autoPublishDailyDeals: z.boolean(),
        autoPublishDailyDealStories: z.boolean(),
        storiesStartTime: z.string().regex(TIME_PATTERN, "La hora de inicio tiene que ser HH:mm (ej: 10:00)"),
        storiesIntervalMinutes: z.coerce
            .number()
            .int("El intervalo va en minutos enteros")
            .min(MIN_STORIES_INTERVAL_MINUTES, `El intervalo mínimo es de ${MIN_STORIES_INTERVAL_MINUTES} minutos`)
            .max(MAX_STORIES_INTERVAL_MINUTES, `El intervalo máximo es de ${MAX_STORIES_INTERVAL_MINUTES} minutos`),
        autoReplyEnabled: z.boolean(),
        dmProductTemplate: dmTemplate,
        dmDailyDealTemplate: dmTemplate,
        publicReplyTemplate: z
            .string()
            .trim()
            .max(MAX_PUBLIC_REPLY_LENGTH, `La respuesta pública no puede superar los ${MAX_PUBLIC_REPLY_LENGTH} caracteres`),
    })
    .refine((s) => new Set(s.categoryHashtags.map((c) => c.categoryId)).size === s.categoryHashtags.length, {
        message: "Hay una categoría repetida en los hashtags por categoría",
        path: ["categoryHashtags"],
    });

export const instagramPublishSchema = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("product"), productId: objectId, caption: z.string() }),
    z.object({ kind: z.literal("daily_deal"), caption: z.string() }),
]);

export type InstagramPublishInput = z.infer<typeof instagramPublishSchema>;

// Historia de un producto: "daily_deal" usa el diseño de la oferta del día (y la tanda de hoy)
export const instagramStorySchema = z.object({
    productId: objectId,
    kind: z.enum(["product", "daily_deal"]).default("product"),
});

export type InstagramStoryInput = z.infer<typeof instagramStorySchema>;

// Hashtags del día que manda la tarea programada para los productos de la oferta de hoy
export const instagramDailyHashtagsSchema = z.object({
    products: z
        .array(z.object({ productId: objectId, hashtags: hashtagList.refine((t) => t.length > 0, "Faltan los hashtags") }))
        .max(50),
    carousel: hashtagList.optional(),
});
