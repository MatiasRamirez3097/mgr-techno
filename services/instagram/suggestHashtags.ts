import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { connectDB } from "@/lib/mongodb";
import {
    AI_HASHTAG_MODEL,
    AI_HASHTAG_SYSTEM,
    aiHashtagCacheKey,
    aiHashtagSchema,
    buildHashtagPrompt,
    cleanAiHashtags,
    type AiHashtagProduct,
} from "@/lib/instagram/aiHashtags";
import { InstagramHashtagSuggestionModel } from "@/models/InstagramHashtagSuggestion";

let client: Anthropic | null = null;

/** La sugerencia con IA sólo funciona si está la clave de la API de Anthropic */
export const isAiHashtagsAvailable = () => Boolean(process.env.ANTHROPIC_API_KEY);

/**
 * Hashtags sugeridos con IA para un post o historia. Devuelve null si no hay clave o si falla
 * (el post sigue con los hashtags de las categorías): nunca frena una publicación.
 */
export async function suggestHashtags({
    productIds,
    products,
    count,
    exclude,
}: {
    productIds: string[];
    products: AiHashtagProduct[];
    count: number;
    exclude: string[];
}): Promise<string[] | null> {
    if (count <= 0 || products.length === 0 || !isAiHashtagsAvailable()) return null;

    const key = aiHashtagCacheKey(productIds, count, exclude);
    await connectDB();
    const cached = await InstagramHashtagSuggestionModel.findOne({ key }, { hashtags: 1 }).lean<{
        hashtags: string[];
    }>();
    if (cached?.hashtags?.length) return cached.hashtags;

    try {
        client ??= new Anthropic();
        const response = await client.beta.messages.parse({
            model: AI_HASHTAG_MODEL,
            max_tokens: 2000,
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            output_config: { effort: "low", format: betaZodOutputFormat(aiHashtagSchema) },
            system: AI_HASHTAG_SYSTEM,
            messages: [{ role: "user", content: buildHashtagPrompt(products, count, exclude) }],
        });
        if (response.stop_reason === "refusal" || !response.parsed_output) return null;

        const hashtags = cleanAiHashtags(response.parsed_output.hashtags, count, exclude);
        if (hashtags.length === 0) return null;
        await InstagramHashtagSuggestionModel.updateOne(
            { key },
            { $set: { hashtags, model: response.model, createdAt: new Date() } },
            { upsert: true },
        );
        return hashtags;
    } catch (error) {
        if (error instanceof Anthropic.AuthenticationError) {
            console.error("[instagram] Hashtags con IA: la clave ANTHROPIC_API_KEY no es válida");
        } else if (error instanceof Anthropic.RateLimitError) {
            console.error("[instagram] Hashtags con IA: límite de uso de la API de Anthropic");
        } else if (error instanceof Anthropic.APIError) {
            console.error(`[instagram] Hashtags con IA: error ${error.status} de la API de Anthropic`, error.message);
        } else {
            console.error("[instagram] Hashtags con IA: no se pudieron sugerir", error);
        }
        return null;
    }
}
