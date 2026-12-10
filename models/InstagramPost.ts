import { Schema, model, models } from "mongoose";

/**
 * Publicación hecha desde el admin. Guarda qué productos muestra: el bot de DMs la
 * usa para responder con el link correcto a quien comente.
 */
const InstagramPostSchema = new Schema(
    {
        mediaId: { type: String, required: true, unique: true },
        permalink: { type: String, default: null },
        kind: { type: String, enum: ["product", "daily_deal"], required: true },
        // "story": historia de un solo producto (dura 24 h; se responde por DM, no se comenta)
        format: { type: String, enum: ["post", "story"], default: "post" },
        productIds: [{ type: Schema.Types.ObjectId, ref: "Product" }],
        // Ofertas del día: fecha de la tanda (YYYY-MM-DD)
        dealDate: { type: String, default: null, index: true },
        // Las historias no tienen descripción
        caption: { type: String, default: "" },
        // Palabra que había que comentar al publicar
        keyword: { type: String, required: true },
        imageUrls: [{ type: String }],
        // "auto" = la publicó el cron
        publishedBy: { type: String, default: null },
        publishedAt: { type: Date, default: Date.now, index: true },
        // Métricas de Instagram (se actualizan con el cron diario o el botón del panel)
        insights: {
            type: {
                reach: { type: Number, default: null },
                views: { type: Number, default: null },
                saved: { type: Number, default: null },
                shares: { type: Number, default: null },
                likes: { type: Number, default: null },
                comments: { type: Number, default: null },
            },
            default: null,
        },
        insightsUpdatedAt: { type: Date, default: null },
        // Por qué no se pudieron traer (por ejemplo, falta el permiso o el post se borró)
        insightsError: { type: String, default: null },
    },
    { timestamps: true },
);

export const InstagramPostModel = models.InstagramPost || model("InstagramPost", InstagramPostSchema, "instagram_posts");
