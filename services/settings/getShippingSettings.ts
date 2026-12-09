import { connectDB } from "@/lib/mongodb";
import { StoreSettingsModel } from "@/models/StoreSettings";
import { DEFAULT_TRACKING_URL_TEMPLATES } from "@/lib/shipping/tracking";
import type { ShippingSettingsDTO } from "@/types/shared/settings";

export type ShippingSettingsDoc = Partial<ShippingSettingsDTO>;

export const mapShippingSettings = (doc: ShippingSettingsDoc | null): ShippingSettingsDTO => ({
    andreaniTrackingUrl: doc?.andreaniTrackingUrl || DEFAULT_TRACKING_URL_TEMPLATES.andreaniTrackingUrl,
    viacargoTrackingUrl: doc?.viacargoTrackingUrl || DEFAULT_TRACKING_URL_TEMPLATES.viacargoTrackingUrl,
});

/** Plantillas de link de seguimiento de cada correo (sólo admin; no va en getStoreSettings). */
export async function getShippingSettings(): Promise<ShippingSettingsDTO> {
    await connectDB();
    const doc = await StoreSettingsModel.findById("store", {
        andreaniTrackingUrl: 1,
        viacargoTrackingUrl: 1,
    }).lean<ShippingSettingsDoc>();
    return mapShippingSettings(doc);
}
