import mongoose from "mongoose";

import { connectDB } from "@/lib/mongodb";
import { pickChanges, PRODUCT_DATA_FIELDS, type FieldDecisions } from "@/lib/productDataReview/fields";
import { submitProductDataReviewsSchema } from "@/lib/validators/productDataReviewSchema";
import { ProductDataReviewModel } from "@/models/ProductDataReview";
import { ProductModel } from "@/models/Product";
import type { ProductDataReviewStatus } from "@/types/shared/productDataReview";
import { getProductDataReviewSettings } from "@/services/settings/getProductDataReviewSettings";
import { findProductsWithData, productDataFromDoc, writeProductData } from "./productDataValues";

export interface SubmitProductDataResult {
    productId: string;
    status: ProductDataReviewStatus | "not_found";
    changedFields: string[];
}

/**
 * Recibe lo que investigó la tarea programada. Guarda sólo lo que cambia respecto del producto y,
 * si la configuración no exige aprobación y la confianza no es baja, lo aplica en el momento.
 * Cada producto queda marcado como revisado aunque no haya cambios.
 */
export async function submitProductDataReviews(data: unknown): Promise<SubmitProductDataResult[]> {
    const { reviews } = submitProductDataReviewsSchema.parse(data);
    await connectDB();

    const { productDataReviewRequiresApproval } = await getProductDataReviewSettings();
    const products = await findProductsWithData(reviews.map((r) => r.productId));
    const byId = new Map(products.map((p) => [p._id.toString(), p]));
    const results: SubmitProductDataResult[] = [];

    for (const review of reviews) {
        const product = byId.get(review.productId);
        if (!product) {
            results.push({ productId: review.productId, status: "not_found", changedFields: [] });
            continue;
        }

        const previous = productDataFromDoc(product);
        const proposed = pickChanges(previous, review);
        const fields = PRODUCT_DATA_FIELDS.filter((f) => proposed[f] !== undefined);
        const autoApply = fields.length > 0 && !productDataReviewRequiresApproval && review.confidence !== "low";
        const status: ProductDataReviewStatus = fields.length === 0 ? "no_changes" : autoApply ? "applied" : "pending";
        const now = new Date();

        const session = await mongoose.startSession();
        try {
            await session.withTransaction(async () => {
                // Una revisión nueva reemplaza a la que esperaba aprobación
                await ProductDataReviewModel.updateMany(
                    { productId: product._id, status: "pending" },
                    { $set: { status: "rejected", resolvedBy: "Reemplazada por una revisión nueva", resolvedAt: now } },
                    { session },
                );

                const decisions: FieldDecisions = autoApply ? Object.fromEntries(fields.map((f) => [f, "new"])) : {};
                await ProductDataReviewModel.create(
                    [
                        {
                            productId: product._id,
                            productName: product.name,
                            status,
                            proposed,
                            previous,
                            decisions,
                            confidence: review.confidence,
                            notes: review.notes,
                            sources: review.sources,
                            autoApplied: autoApply,
                            resolvedBy: status === "pending" ? "" : "Tarea programada",
                            resolvedAt: status === "pending" ? null : now,
                        },
                    ],
                    { session },
                );

                if (autoApply) await writeProductData(product._id, proposed, session);
                await ProductModel.updateOne({ _id: product._id }, { $set: { dataReviewedAt: now } }, { session });
            });
        } finally {
            await session.endSession();
        }

        results.push({ productId: review.productId, status, changedFields: fields });
    }

    return results;
}
