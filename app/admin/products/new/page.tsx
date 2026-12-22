import { connectDB } from "@/lib/mongodb";
import { ProductForm } from "@/components/admin/ProductForm";
import { getCategoriesBase } from "@/services/categories/getCategoriesBase";
import { getBrandsBase } from "@/services/brands/getBrandsBase";
import type { CategoryDTO } from "@/types/shared/category";
import type { BrandDTO } from "@/types/shared/brand";
import type { PricingSettingsDTO } from "@/types/shared/settings";
import { getPricingSettings } from "@/services/settings/getPricingSettings";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";

export const dynamic = "force-dynamic";

export default async function AdminNewProductPage() {
    await connectDB();
    const [categories, brands, pricingSettings]: [CategoryDTO[], BrandDTO[], PricingSettingsDTO] =
        await Promise.all([
            getCategoriesBase({ limit: 0 }),
            getBrandsBase({ limit: 0 }),
            getPricingSettings(),
        ]);

    return (
        <div>
            <AdminPageHeader
                back={{ href: "/admin/products", label: "Productos" }}
                title="Nuevo producto"
            />
            <ProductForm
                categories={categories}
                brands={brands}
                installmentPromoFeePercent={pricingSettings.installmentPromoFeePercent}
                mode="create"
            />
        </div>
    );
}
