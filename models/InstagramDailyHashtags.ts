import { Schema, model, models } from "mongoose";

/**
 * Hashtags del día para los productos de la oferta del día: los carga la tarea programada que
 * revisa la oferta cada mañana (`/api/webhooks/instagram-hashtags`). Valen sólo para ese día; se
 * borran solos a los 3 días. productId null = los del carrusel de la oferta.
 */
const InstagramDailyHashtagsSchema = new Schema(
    {
        // Día de la oferta (YYYY-MM-DD, hora de Argentina)
        dealDate: { type: String, required: true },
        productId: { type: String, default: null },
        hashtags: [{ type: String }],
        createdAt: { type: Date, default: Date.now, expires: 3 * 24 * 60 * 60 },
    },
    { collection: "instagram_daily_hashtags", versionKey: false },
);

InstagramDailyHashtagsSchema.index({ dealDate: 1, productId: 1 }, { unique: true });

export const InstagramDailyHashtagsModel =
    models.InstagramDailyHashtags || model("InstagramDailyHashtags", InstagramDailyHashtagsSchema);
