import { connectDB } from "@/lib/mongodb";
import { InstagramConfigModel } from "@/models/InstagramConfig";
import { instagramSettingsSchema } from "@/lib/validators/instagramSchema";
import type { InstagramSettingsDTO } from "@/types/shared/instagram";
import { INSTAGRAM_CONFIG_ID, mapInstagramSettings, type InstagramSettingsDoc } from "./getInstagramSettings";

/** Guarda la configuración de Instagram (lanza ZodError si es inválida) */
export async function updateInstagramSettings(data: unknown): Promise<InstagramSettingsDTO> {
    const parsed = instagramSettingsSchema.parse(data);
    await connectDB();
    const doc = await InstagramConfigModel.findByIdAndUpdate(
        INSTAGRAM_CONFIG_ID,
        { $set: { ...parsed, keyword: parsed.keyword.toLocaleUpperCase("es-AR") } },
        { upsert: true, returnDocument: "after", runValidators: true },
    ).lean<InstagramSettingsDoc>();
    return mapInstagramSettings(doc);
}
