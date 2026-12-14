import mongoose from "mongoose";

import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { ProductModel } from "@/models/Product";

/** Vuelve a poner productos en la cola de la tarea de revisión ("Revisar de nuevo"). */
export async function requeueProductDataReview(productIds: string[]): Promise<number> {
    if (productIds.length === 0 || !productIds.every((id) => mongoose.isValidObjectId(id))) {
        throw new BusinessError("Productos inválidos", 400);
    }
    await connectDB();
    const result = await ProductModel.updateMany({ _id: { $in: productIds } }, { $set: { dataReviewedAt: null } });
    return result.modifiedCount;
}
