import { connectDB } from "@/lib/mongodb";
import { DEFAULT_MAINTENANCE_SETTINGS } from "@/lib/maintenance/maintenance";
import { StoreSettingsModel } from "@/models/StoreSettings";
import type { MaintenanceSettingsDTO } from "@/types/shared/settings";

type MaintenanceDoc = { maintenance?: Partial<MaintenanceSettingsDTO> } | null;

export function mapMaintenanceSettings(doc: MaintenanceDoc): MaintenanceSettingsDTO {
    const m = doc?.maintenance;
    const d = DEFAULT_MAINTENANCE_SETTINGS;
    return {
        enabled: m?.enabled ?? d.enabled,
        title: m?.title || d.title,
        message: m?.message || d.message,
        returnDate: m?.returnDate ?? d.returnDate,
        contactText: m?.contactText ?? d.contactText,
        showWhatsapp: m?.showWhatsapp ?? d.showWhatsapp,
    };
}

/** Modo mantenimiento, sin caché: al prenderlo o apagarlo cambia en el momento. */
export async function getMaintenanceSettings(): Promise<MaintenanceSettingsDTO> {
    await connectDB();
    const doc = await StoreSettingsModel.findById("store", { maintenance: 1 }).lean<MaintenanceDoc>();
    return mapMaintenanceSettings(doc);
}
