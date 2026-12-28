import { getStoreSettings } from "@/services/settings/getStoreSettings";
import { StoreSettingsForm } from "@/components/admin/StoreSettingsForm";
import { DistributorSettingsForm } from "@/components/admin/DistributorSettingsForm";
import { RotationSettingsForm } from "@/components/admin/rotation/RotationSettingsForm";
import { getDistributorSettings } from "@/services/settings/getDistributorSettings";
import { getRotationSettings } from "@/services/settings/getRotationSettings";
import { AnalyticsSettingsForm } from "@/components/admin/analytics/AnalyticsSettingsForm";
import { getAnalyticsSettings } from "@/services/settings/getAnalyticsSettings";
import { ShippingSettingsForm } from "@/components/admin/orders/ShippingSettingsForm";
import { getShippingSettings } from "@/services/settings/getShippingSettings";
import { ProductDataReviewSettingsForm } from "@/components/admin/productDataReview/ProductDataReviewSettingsForm";
import { getProductDataReviewSettings } from "@/services/settings/getProductDataReviewSettings";
import { WarrantySettingsForm } from "@/components/admin/serials/WarrantySettingsForm";
import { getWarrantySettings } from "@/services/settings/getWarrantySettings";
import { MaintenanceSettingsForm } from "@/components/admin/settings/MaintenanceSettingsForm";
import { getMaintenanceSettings } from "@/services/settings/getMaintenanceSettings";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";

export default async function AdminSettingsPage() {
    const [
        settings,
        distributorSettings,
        rotationSettings,
        analyticsSettings,
        shippingSettings,
        productDataSettings,
        warrantySettings,
        maintenanceSettings,
    ] = await Promise.all([
        getStoreSettings(),
        getDistributorSettings(),
        getRotationSettings(),
        getAnalyticsSettings(),
        getShippingSettings(),
        getProductDataReviewSettings(),
        getWarrantySettings(),
        getMaintenanceSettings(),
    ]);

    return (
        <div className="max-w-2xl">
            <AdminPageHeader title="Configuración" />
            <div className="flex flex-col gap-6">
                <StoreSettingsForm initialSettings={settings} />
                <ShippingSettingsForm initialSettings={shippingSettings} />
                <DistributorSettingsForm initialSettings={distributorSettings} />
                <RotationSettingsForm initialSettings={rotationSettings} />
                <WarrantySettingsForm initialSettings={warrantySettings} />
                <ProductDataReviewSettingsForm initialSettings={productDataSettings} />
                <AnalyticsSettingsForm initialSettings={analyticsSettings} />
                <MaintenanceSettingsForm initialSettings={maintenanceSettings} />
            </div>
        </div>
    );
}
