import { Schema, model, models } from "mongoose";

/**
 * Conexión con la cuenta de Instagram (documento único, _id "instagram"). El token vive sólo en la
 * variable INSTAGRAM_ACCESS_TOKEN (usuario del sistema de Meta, no vence); acá se guarda qué cuenta
 * le corresponde, para no consultarla en cada publicación, y el último error.
 */
const InstagramAccountSchema = new Schema(
    {
        _id: { type: String, default: "instagram" },
        // Huella (sha256) del token de la variable de entorno: si cambia, se vuelve a averiguar la cuenta
        envTokenFingerprint: { type: String, select: false },
        userId: { type: String, default: null },
        username: { type: String, default: null },
        verifiedAt: { type: Date, default: null },
        // Cuándo se suscribió la cuenta a los avisos de comentarios del webhook
        webhookSubscribedAt: { type: Date, default: null },
        lastError: { type: String, default: null },
        lastErrorAt: { type: Date, default: null },
    },
    { timestamps: true },
);

export const InstagramAccountModel =
    models.InstagramAccount || model("InstagramAccount", InstagramAccountSchema, "instagram_account");
