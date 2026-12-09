import { connectDB } from "@/lib/mongodb";
import { StoreSettingsModel } from "@/models/StoreSettings";
import { DEFAULT_TRACKING_URL_TEMPLATES } from "@/lib/shipping/tracking";
import type { ShippingSettingsDTO } from "@/types/shared/settings";

export type ShippingSettingsDoc = Partial<{
    andreaniTrackingUrl: string;
    viacargoTrackingUrl: string;
    andreaniSender: Partial<ShippingSettingsDTO["andreaniSender"]>;
    andreaniOrigin: Partial<ShippingSettingsDTO["andreaniOrigin"]>;
}>;

export const mapShippingSettings = (doc: ShippingSettingsDoc | null): ShippingSettingsDTO => ({
    andreaniTrackingUrl: doc?.andreaniTrackingUrl || DEFAULT_TRACKING_URL_TEMPLATES.andreaniTrackingUrl,
    viacargoTrackingUrl: doc?.viacargoTrackingUrl || DEFAULT_TRACKING_URL_TEMPLATES.viacargoTrackingUrl,
    andreaniSender: {
        fullName: doc?.andreaniSender?.fullName || "",
        email: doc?.andreaniSender?.email || "",
        documentType: doc?.andreaniSender?.documentType || "DNI",
        documentNumber: doc?.andreaniSender?.documentNumber || "",
        phone: doc?.andreaniSender?.phone || "",
    },
    andreaniOrigin: {
        postcode: doc?.andreaniOrigin?.postcode || "",
        street: doc?.andreaniOrigin?.street || "",
        number: doc?.andreaniOrigin?.number || "",
        city: doc?.andreaniOrigin?.city || "",
        region: doc?.andreaniOrigin?.region || "",
        extra: doc?.andreaniOrigin?.extra || "",
    },
});

/** Plantillas de link de seguimiento de cada correo (sólo admin; no va en getStoreSettings). */
export async function getShippingSettings(): Promise<ShippingSettingsDTO> {
    await connectDB();
    const doc = await StoreSettingsModel.findById("store", {
        andreaniTrackingUrl: 1,
        viacargoTrackingUrl: 1,
        andreaniSender: 1,
        andreaniOrigin: 1,
    }).lean<ShippingSettingsDoc>();
    return mapShippingSettings(doc);
}
