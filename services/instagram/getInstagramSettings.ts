import { connectDB } from "@/lib/mongodb";
import { InstagramConfigModel } from "@/models/InstagramConfig";
import {
    DEFAULT_DAILY_DEAL_CAPTION_TEMPLATE,
    DEFAULT_KEYWORD,
    DEFAULT_PRODUCT_CAPTION_TEMPLATE,
} from "@/lib/instagram/caption";
import type { InstagramSettingsDTO } from "@/types/shared/instagram";

export const INSTAGRAM_CONFIG_ID = "instagram";

export type InstagramSettingsDoc = Partial<InstagramSettingsDTO> & {
    productCaptionTemplate?: string | null;
    dailyDealCaptionTemplate?: string | null;
};

export function mapInstagramSettings(doc: InstagramSettingsDoc | null): InstagramSettingsDTO {
    return {
        keyword: doc?.keyword || DEFAULT_KEYWORD,
        productCaptionTemplate: doc?.productCaptionTemplate || DEFAULT_PRODUCT_CAPTION_TEMPLATE,
        dailyDealCaptionTemplate: doc?.dailyDealCaptionTemplate || DEFAULT_DAILY_DEAL_CAPTION_TEMPLATE,
        defaultHashtags: doc?.defaultHashtags ?? [],
        categoryHashtags: (doc?.categoryHashtags ?? []).map((c) => ({
            categoryId: String(c.categoryId),
            hashtags: c.hashtags ?? [],
        })),
        autoPublishDailyDeals: doc?.autoPublishDailyDeals ?? false,
    };
}

/** Configuración de Instagram (sólo admin; valores por defecto si no se guardó nunca) */
export async function getInstagramSettings(): Promise<InstagramSettingsDTO> {
    await connectDB();
    const doc = await InstagramConfigModel.findById(INSTAGRAM_CONFIG_ID).lean<InstagramSettingsDoc>();
    return mapInstagramSettings(doc);
}
