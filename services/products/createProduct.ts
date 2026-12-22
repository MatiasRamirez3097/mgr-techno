import { Types } from "mongoose";

import { connectDB } from "@/lib/mongodb";

import { ProductModel } from "@/models";

import { mapProductToDTO } from "@/lib/mappers/productMapper";
import { generateUniqueProductSlug } from "@/services/products/generateUniqueSlug";
import { calculateBundleMetrics } from "@/services/products/recalculateBundlesStock";
import { revalidateProductsCache } from "./getCatalogProducts";
import { parseInstallmentPromoEndsAt } from "@/lib/pricing";

import type { CreateProductDTO } from "@/lib/validators/productSchema";

export async function createProduct(data: CreateProductDTO) {
    await connectDB();

    // =========================
    // NORMALIZE
    // =========================

    const salePrice =
        data.salePrice && data.salePrice > 0 ? data.salePrice : null;

    // =========================
    // BRAND
    // =========================

    const brand =
        data.brand && data.brand.trim() !== "" && Types.ObjectId.isValid(data.brand)
            ? new Types.ObjectId(data.brand)
            : undefined;

    // =========================
    // CATEGORIES
    // =========================

    const categories =
        data.categories?.map((id) => new Types.ObjectId(id)) || [];

    const slug = data.slug || (await generateUniqueProductSlug(data.name));

    // =========================
    // BUNDLE / SIMPLE METRICS
    // =========================
    const isBundle = data.type === "bundle";
    let finalRegularPrice = data.regularPrice;
    let finalAvailableStock = 0;
    let finalIsAvailable = false;
    let finalBundleItems: { productId: Types.ObjectId; quantity: number }[] = [];
    let finalBundleItemsCount = 0;
    let finalWeight = data.weight;
    let finalDimensions = data.dimensions;

    if (isBundle) {
        const metrics = await calculateBundleMetrics(data.bundleItems || []);
        finalRegularPrice = metrics.regularPrice;
        finalAvailableStock = metrics.availableStock;
        finalIsAvailable = metrics.isAvailable;
        finalBundleItems = metrics.normalizedBundleItems;
        finalBundleItemsCount = metrics.bundleItemsCount;

        if (!finalWeight || Number(finalWeight) <= 0) {
            finalWeight = metrics.totalWeight;
        }
        const hasDims =
            finalDimensions &&
            (Number(finalDimensions.length) > 0 ||
                Number(finalDimensions.width) > 0 ||
                Number(finalDimensions.height) > 0);
        if (!hasDims) {
            finalDimensions = metrics.estimatedDimensions;
        }

        if (!salePrice || salePrice <= 0) {
            throw new Error(
                "El precio de oferta es obligatorio para un producto tipo combo",
            );
        }
        if (salePrice >= finalRegularPrice) {
            throw new Error(
                `El precio de oferta del combo ($${salePrice}) debe ser menor a la suma de precios regulares de sus componentes ($${finalRegularPrice})`,
            );
        }
    }

    // =========================
    // CREATE
    // =========================

    const product = await ProductModel.create({
        name: data.name,

        slug,

        brand,

        type: data.type || "simple",

        effectivePrice:
            salePrice !== null && salePrice > 0 && salePrice < finalRegularPrice
                ? salePrice
                : finalRegularPrice,

        availableStock: finalAvailableStock,
        totalStock: finalAvailableStock,
        isAvailable: finalIsAvailable,

        regularPrice: finalRegularPrice,

        salePrice,

        taxRate: data.taxRate,

        image: data.image || "",

        images: data.images || [],

        hasSerialNumber: isBundle ? false : data.hasSerialNumber,
        warrantyMonths: data.warrantyMonths ?? null,

        manageStock: data.manageStock,

        shortDescription: data.shortDescription,

        description: data.description,

        weight: finalWeight,

        dimensions: finalDimensions,

        categories,

        featured: data.featured,

        status: data.status,

        sku: data.sku,

        mpn: data.mpn,

        gtin: data.gtin,

        bundleItemsCount: finalBundleItemsCount,
        bundleItems: finalBundleItems,

        attributes: Array.isArray(data.attributes) ? data.attributes : [],

        hasFreeShipping: data.hasFreeShipping ?? false,

        installmentPromo: data.installmentPromo ?? false,
        installmentPromoEndsAt: data.installmentPromo
            ? parseInstallmentPromoEndsAt(data.installmentPromoEndsAt)
            : null,

        shippingSize: data.shippingSize || "standard",
    });

    revalidateProductsCache();

    return mapProductToDTO(product.toObject());
}
