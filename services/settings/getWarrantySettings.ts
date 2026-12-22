import { connectDB } from "@/lib/mongodb";
import { StoreSettingsModel } from "@/models/StoreSettings";
import type { WarrantySettingsDTO } from "@/types/shared/settings";

export const DEFAULT_WARRANTY_MONTHS = 12;

export const mapWarrantySettings = (doc: Partial<WarrantySettingsDTO> | null): WarrantySettingsDTO => ({
    defaultWarrantyMonths: doc?.defaultWarrantyMonths ?? DEFAULT_WARRANTY_MONTHS,
});

/** Garantía al cliente por defecto (los productos pueden definir la suya). */
export async function getWarrantySettings(): Promise<WarrantySettingsDTO> {
    await connectDB();
    const doc = await StoreSettingsModel.findById("store", { defaultWarrantyMonths: 1 }).lean<
        Partial<WarrantySettingsDTO>
    >();
    return mapWarrantySettings(doc);
}
