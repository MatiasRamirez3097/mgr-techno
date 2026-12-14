import { connectDB } from "@/lib/mongodb";
import { StoreSettingsModel } from "@/models/StoreSettings";
import { warrantySettingsSchema } from "@/lib/validators/storeSettingsSchema";
import type { WarrantySettingsDTO } from "@/types/shared/settings";
import { mapWarrantySettings } from "./getWarrantySettings";

export async function updateWarrantySettings(data: unknown): Promise<WarrantySettingsDTO> {
    const parsed = warrantySettingsSchema.parse(data);
    await connectDB();
    const doc = await StoreSettingsModel.findByIdAndUpdate(
        "store",
        { $set: parsed },
        { upsert: true, returnDocument: "after", runValidators: true },
    ).lean<Partial<WarrantySettingsDTO>>();
    return mapWarrantySettings(doc);
}
