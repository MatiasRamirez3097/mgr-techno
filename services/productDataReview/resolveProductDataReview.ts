import mongoose from "mongoose";

import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { PRODUCT_DATA_FIELDS, valuesToApply, type FieldDecisions, type ProductDataValues } from "@/lib/productDataReview/fields";
import { resolveProductDataReviewSchema } from "@/lib/validators/productDataReviewSchema";
import { ProductDataReviewModel } from "@/models/ProductDataReview";
import { writeProductData } from "./productDataValues";

/**
 * Resuelve una propuesta pendiente: "apply" guarda en el producto los campos elegidos como "new"
 * (los "keep" conservan el valor anterior); "reject" la descarta sin tocar el producto.
 */
export async function resolveProductDataReview(id: string, data: unknown, resolvedBy: string) {
    if (!mongoose.isValidObjectId(id)) throw new BusinessError("ID inválido", 400);
    const input = resolveProductDataReviewSchema.parse(data);

    await connectDB();
    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            const review = await ProductDataReviewModel.findOne({ _id: id, status: "pending" })
                .session(session)
                .lean<{ _id: mongoose.Types.ObjectId; productId: mongoose.Types.ObjectId; proposed: ProductDataValues }>();
            if (!review) throw new BusinessError("La revisión no existe o ya fue resuelta", 409);

            const now = new Date();
            if (input.action === "reject") {
                await ProductDataReviewModel.updateOne(
                    { _id: review._id },
                    { $set: { status: "rejected", resolvedBy, resolvedAt: now } },
                    { session },
                );
                return;
            }

            const decisions: FieldDecisions = {};
            for (const field of PRODUCT_DATA_FIELDS) {
                if (review.proposed?.[field] !== undefined) decisions[field] = input.decisions[field] ?? "new";
            }
            const values = valuesToApply(review.proposed ?? {}, decisions);
            const appliedAny = Object.keys(values).length > 0;

            await writeProductData(review.productId, values, session);
            await ProductDataReviewModel.updateOne(
                { _id: review._id },
                // Conservar todo equivale a descartarla
                { $set: { status: appliedAny ? "applied" : "rejected", decisions, resolvedBy, resolvedAt: now } },
                { session },
            );
        });
    } finally {
        await session.endSession();
    }
}
