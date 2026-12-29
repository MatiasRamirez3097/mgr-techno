import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { dollarSettingsSchema } from "@/lib/validators/dollarAdjustmentSchema";
import { CategoryModel } from "@/models/Category";
import { ProductModel } from "@/models/Product";
import { StoreSettingsModel } from "@/models/StoreSettings";
import { getCategoryMargins } from "@/services/pricing/getCategoryMargins";
import type { DollarAdjustmentSettings } from "@/types/shared/dollarAdjustment";
import { getDollarParticipants } from "./getDollarParticipants";

/** Qué productos participan del ajuste por dólar: general, por categoría y excepciones por producto. */
export async function getDollarSettings(): Promise<DollarAdjustmentSettings> {
    await connectDB();
    const [store, tree, categoryDocs, products] = await Promise.all([
        StoreSettingsModel.findById("store", { dollarAdjustDefault: 1 }).lean<{ dollarAdjustDefault?: boolean }>(),
        getCategoryMargins(),
        CategoryModel.find({ dollarAdjust: { $in: [true, false] } }, { dollarAdjust: 1 }).lean<
            { _id: Types.ObjectId; dollarAdjust: boolean }[]
        >(),
        ProductModel.find({ dollarAdjust: { $in: [true, false] } }, { name: 1, dollarAdjust: 1 })
            .sort({ name: 1 })
            .lean<{ _id: Types.ObjectId; name: string; dollarAdjust: boolean }[]>(),
    ]);
    const byCategory = new Map(categoryDocs.map((c) => [c._id.toString(), c.dollarAdjust]));
    return {
        general: store?.dollarAdjustDefault ?? false,
        categories: tree.map(({ id, name, depth, parentId }) => ({
            id,
            name,
            depth,
            parentId,
            dollarAdjust: byCategory.get(id) ?? null,
        })),
        products: products.map((p) => ({ id: p._id.toString(), name: p.name, dollarAdjust: p.dollarAdjust })),
    };
}

/** Guarda quiénes participan. No cambia precios: a los nuevos les registra el precio base y el dólar de hoy. */
export async function updateDollarSettings(data: unknown): Promise<{ participants: number }> {
    const parsed = dollarSettingsSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);
    const { general, categories, products } = parsed.data;

    await connectDB();
    const toOp = ({ id, dollarAdjust }: { id: string; dollarAdjust: boolean | null }) => ({
        updateOne: { filter: { _id: id }, update: { $set: { dollarAdjust } }, timestamps: false },
    });
    await StoreSettingsModel.updateOne({ _id: "store" }, { $set: { dollarAdjustDefault: general } }, { upsert: true });
    if (categories.length > 0) await CategoryModel.bulkWrite(categories.map(toOp));
    if (products.length > 0) await ProductModel.bulkWrite(products.map(toOp));

    return { participants: (await getDollarParticipants()).products.length };
}
