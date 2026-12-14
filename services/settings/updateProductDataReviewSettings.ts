import { connectDB } from "@/lib/mongodb";
import { StoreSettingsModel } from "@/models/StoreSettings";
import { productDataReviewSettingsSchema } from "@/lib/validators/storeSettingsSchema";
import type { ProductDataReviewSettingsDTO } from "@/types/shared/settings";
import {
    mapProductDataReviewSettings,
    type ProductDataReviewSettingsDoc,
} from "./getProductDataReviewSettings";

export async function updateProductDataReviewSettings(data: unknown): Promise<ProductDataReviewSettingsDTO> {
    const parsed = productDataReviewSettingsSchema.parse(data);
    await connectDB();
    const doc = await StoreSettingsModel.findByIdAndUpdate(
        "store",
        { $set: parsed },
        { upsert: true, returnDocument: "after", runValidators: true },
    ).lean<ProductDataReviewSettingsDoc>();
    return mapProductDataReviewSettings(doc);
}
