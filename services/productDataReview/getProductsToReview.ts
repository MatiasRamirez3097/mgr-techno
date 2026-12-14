import type { Types } from "mongoose";

import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models/Product";
import { ProductDistributorLinkModel } from "@/models/ProductDistributorLink";
import type { ProductToReviewDTO } from "@/types/shared/productDataReview";
import { productDataFromDoc, type ProductDataDoc } from "./productDataValues";

const SITE_URL = "https://mgrtechno.com.ar";

/** Productos que la tarea todavía no revisó (los combos no: su caja depende de lo que lleven). */
export const NOT_REVIEWED_FILTER = { type: { $ne: "bundle" }, dataReviewedAt: null };

/**
 * Próximos productos a investigar: primero los publicados, y entre ellos los que no tienen peso o
 * medidas, después los de más stock. Los que ya tienen datos también entran (pueden estar mal).
 */
export async function getProductsToReview(limit: number): Promise<ProductToReviewDTO[]> {
    await connectDB();

    const rows = await ProductModel.aggregate<{ _id: Types.ObjectId }>([
        { $match: NOT_REVIEWED_FILTER },
        {
            $addFields: {
                _published: { $cond: [{ $eq: ["$status", "publish"] }, 1, 0] },
                _missing: {
                    $cond: [
                        {
                            $or: [
                                { $not: [{ $gt: ["$weight", 0] }] },
                                { $not: [{ $gt: ["$dimensions.length", 0] }] },
                                { $not: [{ $gt: ["$dimensions.width", 0] }] },
                                { $not: [{ $gt: ["$dimensions.height", 0] }] },
                            ],
                        },
                        1,
                        0,
                    ],
                },
            },
        },
        { $sort: { _published: -1, _missing: -1, availableStock: -1, _id: 1 } },
        { $limit: limit },
        { $project: { _id: 1 } },
    ]);
    const ids = rows.map((r) => r._id);
    if (ids.length === 0) return [];

    const [products, links] = await Promise.all([
        ProductModel.find({ _id: { $in: ids } })
            .select("name slug status sku weight dimensions gtin mpn brand categories")
            .populate("brand", "name")
            .populate("categories", "name")
            .lean<
                (ProductDataDoc & {
                    _id: Types.ObjectId;
                    name: string;
                    slug: string;
                    status: string;
                    sku?: string;
                    categories?: { name?: string }[];
                })[]
            >(),
        ProductDistributorLinkModel.find({ productId: { $in: ids } })
            .select("productId name")
            .lean<{ productId: Types.ObjectId; name: string }[]>(),
    ]);

    const byId = new Map(products.map((p) => [p._id.toString(), p]));
    return ids.flatMap((id) => {
        const p = byId.get(id.toString());
        if (!p) return [];
        const distributorNames = [
            ...new Set(links.filter((l) => l.productId.equals(id)).map((l) => l.name.trim())),
        ];
        return [
            {
                productId: id.toString(),
                name: p.name,
                url: p.status === "publish" ? `${SITE_URL}/productos/${p.slug}` : "",
                status: p.status,
                categories: (p.categories ?? []).map((c) => c?.name ?? "").filter(Boolean),
                sku: p.sku ?? "",
                distributorNames,
                current: productDataFromDoc(p),
            },
        ];
    });
}
