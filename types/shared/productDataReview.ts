import type { FieldDecisions, ProductDataValues } from "@/lib/productDataReview/fields";

export type ProductDataReviewStatus = "pending" | "applied" | "rejected" | "no_changes";
export type ProductDataConfidence = "high" | "medium" | "low";

export interface ProductDataReviewDTO {
    id: string;
    productId: string;
    productName: string;
    productSlug: string;
    productImage: string;
    status: ProductDataReviewStatus;
    proposed: ProductDataValues;
    previous: ProductDataValues;
    /** Valores del producto hoy (pueden haber cambiado desde la propuesta) */
    current: ProductDataValues;
    decisions: FieldDecisions;
    confidence: ProductDataConfidence;
    notes: string;
    sources: { url: string; note: string }[];
    autoApplied: boolean;
    resolvedBy: string;
    resolvedAt: string | null;
    createdAt: string;
}

export interface ProductDataReviewCounts {
    pending: number;
    applied: number;
    rejected: number;
    no_changes: number;
    /** Productos que la tarea todavía no revisó (sin combos) */
    notReviewed: number;
}

/** Producto que la tarea programada tiene que investigar. */
export interface ProductToReviewDTO {
    productId: string;
    name: string;
    url: string;
    status: string;
    categories: string[];
    sku: string;
    /** Nombres con que lo listan los mayoristas: suelen traer el modelo exacto */
    distributorNames: string[];
    current: ProductDataValues;
}
