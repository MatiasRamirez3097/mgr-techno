import { z } from "zod";
import { TRACKING_CODE_PLACEHOLDER } from "@/lib/shipping/tracking";

export const storeSettingsSchema = z.object({
    mercadoPagoSurchargePercent: z.number().min(0).max(100),
});

export type StoreSettingsInput = z.infer<typeof storeSettingsSchema>;

export const distributorSettingsSchema = z.object({
    pcmoddApplyIva: z.boolean(),
});

const trackingUrlTemplate = (carrier: string) =>
    z
        .string()
        .trim()
        .url(`La URL de seguimiento de ${carrier} no es válida`)
        .startsWith("https://", `La URL de seguimiento de ${carrier} debe empezar con https://`)
        .refine((url) => url.includes(TRACKING_CODE_PLACEHOLDER), {
            message: `La URL de seguimiento de ${carrier} debe incluir ${TRACKING_CODE_PLACEHOLDER}`,
        });

const optionalText = (max = 120) => z.string().trim().max(max);

export const shippingSettingsSchema = z.object({
    andreaniTrackingUrl: trackingUrlTemplate("Andreani"),
    viacargoTrackingUrl: trackingUrlTemplate("Vía Cargo"),
    // Se completan de a poco: la etiqueta avisa qué falta al generarla
    andreaniSender: z.object({
        fullName: optionalText(),
        email: z.union([z.literal(""), z.string().trim().email("El email del remitente no es válido")]),
        documentType: optionalText(10),
        documentNumber: optionalText(20),
        phone: optionalText(30),
    }),
    andreaniOrigin: z.object({
        postcode: optionalText(10),
        street: optionalText(),
        number: optionalText(10),
        city: optionalText(),
        region: optionalText(),
        extra: optionalText(),
    }),
});

export const productDataReviewSettingsSchema = z.object({
    productDataReviewRequiresApproval: z.boolean(),
});

export const warrantySettingsSchema = z.object({
    defaultWarrantyMonths: z.number().int().min(0).max(120),
});

export const analyticsSettingsSchema = z.object({
    analyticsDigestEnabled: z.boolean(),
});

export const pricingSettingsSchema = z
    .object({
        targetMarginPercent: z.number().min(0).max(1000),
        minMarginPercent: z.number().min(0).max(1000),
        priceRoundingStep: z.number().int().min(1).max(100000),
        // Opcional: si no viene, se mantiene el guardado
        installmentPromoFeePercent: z.number().min(0).max(100).optional(),
    })
    .refine((s) => s.minMarginPercent <= s.targetMarginPercent, {
        message: "El margen mínimo no puede ser mayor que el objetivo",
        path: ["minMarginPercent"],
    });

// Límites de los umbrales de "Stock a rotar" (el formulario usa los mismos)
export const ROTATION_LIMITS = {
    rotationSalesWindowDays: { min: 7, max: 730 },
    rotationSlowCoverageDays: { min: 1, max: 3650 },
    rotationOldStockDays: { min: 1, max: 3650 },
    rotationCheaperReplacementPercent: { min: 0, max: 100 },
    rotationCompetitorPercent: { min: 0, max: 100 },
    rotationRestockCoverageDays: { min: 1, max: 365 },
} as const;

const rotationNumber = (key: keyof typeof ROTATION_LIMITS, label: string, integer = true) => {
    const { min, max } = ROTATION_LIMITS[key];
    const base = z.number({ error: `${label}: completá un número` });
    return (integer ? base.int(`${label}: tiene que ser un número entero`) : base)
        .min(min, `${label}: mínimo ${min}`)
        .max(max, `${label}: máximo ${max}`);
};

export const rotationSettingsSchema = z.object({
    rotationSalesWindowDays: rotationNumber("rotationSalesWindowDays", "Ventana de ventas"),
    rotationSlowCoverageDays: rotationNumber("rotationSlowCoverageDays", "Stock lento"),
    rotationOldStockDays: rotationNumber("rotationOldStockDays", "Stock viejo"),
    rotationCheaperReplacementPercent: rotationNumber(
        "rotationCheaperReplacementPercent",
        "Reposición más barata",
        false,
    ),
    rotationCompetitorPercent: rotationNumber("rotationCompetitorPercent", "Competencia más barata", false),
    rotationRestockEnabled: z.boolean(),
    rotationRestockCoverageDays: rotationNumber("rotationRestockCoverageDays", "Reponer"),
    rotationNotifyEnabled: z.boolean(),
});

export type PricingSettingsInput = z.infer<typeof pricingSettingsSchema>;

export const maintenanceSettingsSchema = z.object({
    enabled: z.boolean(),
    title: z.string().trim().min(1, "Falta el título").max(80, "El título es muy largo"),
    message: z.string().trim().min(1, "Falta el mensaje").max(600, "El mensaje es muy largo"),
    returnDate: z.union([z.literal(""), z.iso.date("La fecha de vuelta no es válida")]),
    contactText: z.string().trim().max(300, "El texto de contacto es muy largo"),
    showWhatsapp: z.boolean(),
});
