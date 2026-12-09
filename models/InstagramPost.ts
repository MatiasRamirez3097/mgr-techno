import { Schema, model, models } from "mongoose";

/**
 * Publicación hecha desde el admin. Guarda qué productos muestra: el bot de DMs (PR siguiente) la
 * usa para responder con el link correcto a quien comente.
 */
const InstagramPostSchema = new Schema(
    {
        mediaId: { type: String, required: true, unique: true },
        permalink: { type: String, default: null },
        kind: { type: String, enum: ["product", "daily_deal"], required: true },
        productIds: [{ type: Schema.Types.ObjectId, ref: "Product" }],
        // Ofertas del día: fecha de la tanda (YYYY-MM-DD)
        dealDate: { type: String, default: null, index: true },
        caption: { type: String, required: true },
        // Palabra que había que comentar al publicar
        keyword: { type: String, required: true },
        imageUrls: [{ type: String }],
        // "auto" = la publicó el cron
        publishedBy: { type: String, default: null },
        publishedAt: { type: Date, default: Date.now, index: true },
    },
    { timestamps: true },
);

export const InstagramPostModel = models.InstagramPost || model("InstagramPost", InstagramPostSchema, "instagram_posts");
