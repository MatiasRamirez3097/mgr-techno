import { connectDB } from "@/lib/mongodb";
import { StoreSettingsModel } from "@/models/StoreSettings";
import { maintenanceSettingsSchema } from "@/lib/validators/storeSettingsSchema";
import type { MaintenanceSettingsDTO } from "@/types/shared/settings";
import { mapMaintenanceSettings } from "./getMaintenanceSettings";

export async function updateMaintenanceSettings(data: unknown): Promise<MaintenanceSettingsDTO> {
    const parsed = maintenanceSettingsSchema.parse(data);
    await connectDB();
    const doc = await StoreSettingsModel.findByIdAndUpdate(
        "store",
        { $set: { maintenance: parsed } },
        { upsert: true, returnDocument: "after", runValidators: true },
    ).lean<{ maintenance?: Partial<MaintenanceSettingsDTO> }>();
    return mapMaintenanceSettings(doc);
}
