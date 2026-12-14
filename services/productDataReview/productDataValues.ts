import type { ClientSession, Types } from "mongoose";

import { currentProductData, type ProductDataValues } from "@/lib/productDataReview/fields";
import { slugify } from "@/lib/utils/slugify";
import { BrandModel } from "@/models";
import { ProductModel } from "@/models/Product";

export type ProductDataDoc = {
    weight?: number | null;
    dimensions?: { length?: number; width?: number; height?: number } | null;
    gtin?: string | null;
    mpn?: string | null;
    brand?: { name?: string } | Types.ObjectId | null;
};

const PRODUCT_DATA_SELECT = "name slug image weight dimensions gtin mpn brand";

/** Valores revisables de un producto con la marca ya populada. */
export function productDataFromDoc(doc: ProductDataDoc): ProductDataValues {
    const brand = doc.brand as { name?: string } | null | undefined;
    return currentProductData({ ...doc, brandName: brand && "name" in brand ? brand.name : undefined });
}

export async function findProductsWithData(ids: (string | Types.ObjectId)[], session?: ClientSession) {
    return ProductModel.find({ _id: { $in: ids } })
        .select(PRODUCT_DATA_SELECT)
        .populate("brand", "name")
        .session(session ?? null)
        .lean<(ProductDataDoc & { _id: Types.ObjectId; name: string; slug: string; image?: string })[]>();
}

/** Busca la marca por nombre (sin distinguir mayúsculas ni acentos) o la crea. */
async function resolveBrandId(name: string, session?: ClientSession) {
    const existing = await BrandModel.findOne({ name })
        .collation({ locale: "es", strength: 1 })
        .session(session ?? null)
        .select("_id")
        .lean<{ _id: Types.ObjectId }>();
    if (existing) return existing._id;

    const slug = slugify(name);
    const bySlug = await BrandModel.findOne({ slug }).session(session ?? null).select("_id").lean<{ _id: Types.ObjectId }>();
    if (bySlug) return bySlug._id;

    const [created] = await BrandModel.create([{ name, slug }], { session });
    return created._id as Types.ObjectId;
}

/** Guarda en el producto los valores dados (sólo los presentes) y lo marca como revisado. */
export async function writeProductData(productId: string | Types.ObjectId, values: ProductDataValues, session?: ClientSession) {
    const set: Record<string, unknown> = {};
    if (values.weight !== undefined) set.weight = values.weight;
    if (values.dimensions) set.dimensions = values.dimensions;
    if (values.gtin !== undefined) set.gtin = values.gtin;
    if (values.mpn !== undefined) set.mpn = values.mpn;
    if (values.brand !== undefined) set.brand = await resolveBrandId(values.brand, session);
    if (Object.keys(set).length === 0) return;
    await ProductModel.updateOne({ _id: productId }, { $set: set }, { session, runValidators: true });
}
