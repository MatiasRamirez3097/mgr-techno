import type { Types } from "mongoose";

import { connectDB } from "@/lib/mongodb";
import type { FieldDecisions, ProductDataValues } from "@/lib/productDataReview/fields";
import { ProductDataReviewModel } from "@/models/ProductDataReview";
import { ProductModel } from "@/models/Product";
import type {
    ProductDataConfidence,
    ProductDataReviewCounts,
    ProductDataReviewDTO,
    ProductDataReviewStatus,
} from "@/types/shared/productDataReview";
import { NOT_REVIEWED_FILTER } from "./getProductsToReview";
import { findProductsWithData, productDataFromDoc } from "./productDataValues";

type ReviewDoc = {
    _id: Types.ObjectId;
    productId: Types.ObjectId;
    productName: string;
    status: ProductDataReviewStatus;
    proposed?: ProductDataValues;
    previous?: ProductDataValues;
    decisions?: FieldDecisions;
    confidence: ProductDataConfidence;
    notes?: string;
    sources?: { url: string; note?: string }[];
    autoApplied?: boolean;
    resolvedBy?: string;
    resolvedAt?: Date | null;
    createdAt: Date;
};

// Mongoose guarda subdocumentos vacíos como {}: se limpian los campos sin valor
const clean = (values: ProductDataValues | undefined): ProductDataValues =>
    Object.fromEntries(Object.entries(values ?? {}).filter(([, v]) => v !== undefined && v !== null)) as ProductDataValues;

const PAGE_SIZE = 50;

export async function listProductDataReviews(status: ProductDataReviewStatus, page = 1) {
    await connectDB();

    const filter = { status };
    const [docs, total, countRows, notReviewed] = await Promise.all([
        ProductDataReviewModel.find(filter)
            .sort({ createdAt: status === "pending" ? 1 : -1 })
            .skip((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
            .lean<ReviewDoc[]>(),
        ProductDataReviewModel.countDocuments(filter),
        ProductDataReviewModel.aggregate<{ _id: ProductDataReviewStatus; n: number }>([
            { $group: { _id: "$status", n: { $sum: 1 } } },
        ]),
        ProductModel.countDocuments(NOT_REVIEWED_FILTER),
    ]);

    const products = await findProductsWithData(docs.map((d) => d.productId));
    const byId = new Map(products.map((p) => [p._id.toString(), p]));

    const counts: ProductDataReviewCounts = { pending: 0, applied: 0, rejected: 0, no_changes: 0, notReviewed };
    for (const row of countRows) counts[row._id] = row.n;

    const reviews: ProductDataReviewDTO[] = docs.map((d) => {
        const product = byId.get(d.productId.toString());
        return {
            id: d._id.toString(),
            productId: d.productId.toString(),
            productName: product?.name ?? d.productName,
            productSlug: product?.slug ?? "",
            productImage: product?.image ?? "",
            status: d.status,
            proposed: clean(d.proposed),
            previous: clean(d.previous),
            current: product ? productDataFromDoc(product) : {},
            decisions: d.decisions ?? {},
            confidence: d.confidence,
            notes: d.notes ?? "",
            sources: (d.sources ?? []).map((s) => ({ url: s.url, note: s.note ?? "" })),
            autoApplied: Boolean(d.autoApplied),
            resolvedBy: d.resolvedBy ?? "",
            resolvedAt: d.resolvedAt ? d.resolvedAt.toISOString() : null,
            createdAt: d.createdAt.toISOString(),
        };
    });

    return { reviews, counts, total, page, pageSize: PAGE_SIZE };
}
