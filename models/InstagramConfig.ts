import { Schema, model, models } from "mongoose";

/** Configuración de las publicaciones de Instagram (documento único, _id "instagram"). */
const CategoryHashtagsSchema = new Schema(
    {
        categoryId: { type: String, required: true },
        hashtags: [{ type: String }],
    },
    { _id: false },
);

const InstagramConfigSchema = new Schema(
    {
        _id: { type: String, default: "instagram" },
        // Palabra que la gente comenta para recibir el link por DM
        keyword: { type: String, default: "COMPRAR" },
        productCaptionTemplate: { type: String, default: null },
        dailyDealCaptionTemplate: { type: String, default: null },
        defaultHashtags: [{ type: String }],
        categoryHashtags: { type: [CategoryHashtagsSchema], default: [] },
        // Publicar solo el carrusel de las ofertas del día apenas se generan
        autoPublishDailyDeals: { type: Boolean, default: false },
        // Respuesta automática a quien comenta la palabra: DM con el link y respuesta pública
        autoReplyEnabled: { type: Boolean, default: true },
        dmProductTemplate: { type: String, default: null },
        dmDailyDealTemplate: { type: String, default: null },
        // Vacío: no se responde en público
        publicReplyTemplate: { type: String, default: null },
    },
    { timestamps: true },
);

export const InstagramConfigModel =
    models.InstagramConfig || model("InstagramConfig", InstagramConfigSchema, "instagram_config");
