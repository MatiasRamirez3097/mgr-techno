import { Schema, model, models } from "mongoose";

/**
 * Conexión con la cuenta de Instagram (documento único, _id "instagram"). El primer token sale de
 * la variable INSTAGRAM_ACCESS_TOKEN; como dura 60 días, el cron lo renueva y guarda acá el nuevo.
 * El token no se lee salvo que se pida explícitamente (select: false).
 */
const InstagramAccountSchema = new Schema(
    {
        _id: { type: String, default: "instagram" },
        accessToken: { type: String, select: false },
        // Huella (sha256) del token de la variable de entorno: si cambia, se toma el nuevo
        envTokenFingerprint: { type: String, select: false },
        tokenExpiresAt: { type: Date, default: null },
        tokenRefreshedAt: { type: Date, default: null },
        userId: { type: String, default: null },
        username: { type: String, default: null },
        lastError: { type: String, default: null },
        lastErrorAt: { type: Date, default: null },
    },
    { timestamps: true },
);

export const InstagramAccountModel =
    models.InstagramAccount || model("InstagramAccount", InstagramAccountSchema, "instagram_account");
