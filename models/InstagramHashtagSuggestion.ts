import { Schema, model, models } from "mongoose";
import { AI_HASHTAG_CACHE_DAYS } from "@/lib/instagram/aiHashtags";

/**
 * Hashtags sugeridos con IA, guardados para no volver a pedirlos cada vez que se arma el mismo
 * post. Se borran solos a los AI_HASHTAG_CACHE_DAYS días.
 */
const InstagramHashtagSuggestionSchema = new Schema(
    {
        // Productos + cantidad pedida + hashtags fijos (aiHashtagCacheKey)
        key: { type: String, required: true, unique: true },
        hashtags: [{ type: String }],
        model: { type: String, required: true },
        createdAt: { type: Date, default: Date.now, expires: AI_HASHTAG_CACHE_DAYS * 24 * 60 * 60 },
    },
    { collection: "instagram_hashtag_suggestions", versionKey: false },
);

export const InstagramHashtagSuggestionModel =
    models.InstagramHashtagSuggestion || model("InstagramHashtagSuggestion", InstagramHashtagSuggestionSchema);
