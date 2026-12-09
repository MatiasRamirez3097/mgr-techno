import { connectDB } from "@/lib/mongodb";
import { StoreSettingsModel } from "@/models/StoreSettings";
import { shippingSettingsSchema } from "@/lib/validators/storeSettingsSchema";
import type { ShippingSettingsDTO } from "@/types/shared/settings";
import { mapShippingSettings, type ShippingSettingsDoc } from "./getShippingSettings";

export async function updateShippingSettings(data: unknown): Promise<ShippingSettingsDTO> {
    const parsed = shippingSettingsSchema.parse(data);
    await connectDB();
    const doc = await StoreSettingsModel.findByIdAndUpdate(
        "store",
        { $set: parsed },
        { upsert: true, returnDocument: "after", runValidators: true },
    ).lean<ShippingSettingsDoc>();
    return mapShippingSettings(doc);
}
