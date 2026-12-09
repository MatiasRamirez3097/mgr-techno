import { connectDB } from "@/lib/mongodb";
import { InstagramConfigModel } from "@/models/InstagramConfig";
import {
    DEFAULT_DAILY_DEAL_CAPTION_TEMPLATE,
    DEFAULT_KEYWORD,
    DEFAULT_PRODUCT_CAPTION_TEMPLATE,
} from "@/lib/instagram/caption";
import {
    DEFAULT_DM_DAILY_DEAL_TEMPLATE,
    DEFAULT_DM_PRODUCT_TEMPLATE,
    DEFAULT_PUBLIC_REPLY,
} from "@/lib/instagram/commentReply";
import type { InstagramSettingsDTO } from "@/types/shared/instagram";

export const INSTAGRAM_CONFIG_ID = "instagram";

export type InstagramSettingsDoc = Partial<InstagramSettingsDTO> & {
    productCaptionTemplate?: string | null;
    dailyDealCaptionTemplate?: string | null;
    dmProductTemplate?: string | null;
    dmDailyDealTemplate?: string | null;
    publicReplyTemplate?: string | null;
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
        autoReplyEnabled: doc?.autoReplyEnabled ?? true,
        dmProductTemplate: doc?.dmProductTemplate || DEFAULT_DM_PRODUCT_TEMPLATE,
        dmDailyDealTemplate: doc?.dmDailyDealTemplate || DEFAULT_DM_DAILY_DEAL_TEMPLATE,
        // null = nunca se guardó (va el texto por defecto); "" = el admin lo dejó vacío a propósito
        publicReplyTemplate: doc?.publicReplyTemplate ?? DEFAULT_PUBLIC_REPLY,
    };
}

/** Configuración de Instagram (sólo admin; valores por defecto si no se guardó nunca) */
export async function getInstagramSettings(): Promise<InstagramSettingsDTO> {
    await connectDB();
    const doc = await InstagramConfigModel.findById(INSTAGRAM_CONFIG_ID).lean<InstagramSettingsDoc>();
    return mapInstagramSettings(doc);
}
