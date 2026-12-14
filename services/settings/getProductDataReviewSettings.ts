import { connectDB } from "@/lib/mongodb";
import { StoreSettingsModel } from "@/models/StoreSettings";
import type { ProductDataReviewSettingsDTO } from "@/types/shared/settings";

export type ProductDataReviewSettingsDoc = Partial<ProductDataReviewSettingsDTO>;

export const mapProductDataReviewSettings = (
    doc: ProductDataReviewSettingsDoc | null,
): ProductDataReviewSettingsDTO => ({
    productDataReviewRequiresApproval: doc?.productDataReviewRequiresApproval ?? true,
});

/** Configuración de la revisión de datos de productos (sólo admin; no va en getStoreSettings). */
export async function getProductDataReviewSettings(): Promise<ProductDataReviewSettingsDTO> {
    await connectDB();
    const doc = await StoreSettingsModel.findById("store", {
        productDataReviewRequiresApproval: 1,
    }).lean<ProductDataReviewSettingsDoc>();
    return mapProductDataReviewSettings(doc);
}
