import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models";
import { mapProductToDTO } from "@/lib/mappers/productMapper";
import { generateUniqueProductSlug } from "./generateUniqueSlug";
import { revalidateProductsCache } from "./getCatalogProducts";
import { resolveMargins, suggestPriceFromNetCost } from "@/lib/priceReview";
import { getCategoryMargins } from "@/services/pricing/getCategoryMargins";
import { getPricingSettings } from "@/services/settings/getPricingSettings";
import type { CreateQuickProductDTO } from "@/lib/validators/productSchema";

/** Costo + IVA + margen objetivo de la categoría, en pesos: igual que la revisión de precios. */
async function suggestQuickPrice(data: CreateQuickProductDTO): Promise<number> {
    if (!data.costPrice) return 0;
    const [settings, categories] = await Promise.all([getPricingSettings(), getCategoryMargins()]);
    const { targetMarginPercent } = resolveMargins(
        data.categoryId ? [data.categoryId] : [],
        new Map(categories.map((c) => [c.id, c])),
        settings,
    );
    return suggestPriceFromNetCost({
        cost: data.costPrice,
        currency: data.currency,
        exchangeRate: data.exchangeRate,
        taxRate: data.taxRate ?? 10.5,
        targetMarginPercent,
        roundingStep: settings.priceRoundingStep,
    });
}

/**
 * Alta rápida desde una compra: queda pendiente de revisión. Sin precio de venta, se sugiere uno
 * a partir del costo.
 */
export async function createQuickProduct(data: CreateQuickProductDTO) {
    await connectDB();

    const slug = await generateUniqueProductSlug(data.name);

    const brand =
        data.brand && data.brand.trim() !== "" && Types.ObjectId.isValid(data.brand)
            ? new Types.ObjectId(data.brand)
            : undefined;

    const categories =
        data.categoryId &&
        data.categoryId.trim() !== "" &&
        Types.ObjectId.isValid(data.categoryId)
            ? [new Types.ObjectId(data.categoryId)]
            : [];

    const finalRegularPrice =
        typeof data.regularPrice === "number" && data.regularPrice > 0
            ? data.regularPrice
            : await suggestQuickPrice(data);

    const product = await ProductModel.create({
        name: data.name,
        slug,
        brand,
        type: "simple",
        regularPrice: finalRegularPrice,
        salePrice: null,
        effectivePrice: finalRegularPrice,
        taxRate: data.taxRate ?? 10.5,
        availableStock: 0,
        reservedStock: 0,
        totalStock: 0,
        isAvailable: false,
        hasSerialNumber: Boolean(data.hasSerialNumber),
        manageStock: true,
        status: "pending_review",
        sku: data.sku ? data.sku.trim() : undefined,
        categories,
        attributes: [],
    });

    revalidateProductsCache();

    return {
        ...mapProductToDTO(product.toObject()),
        costPrice: data.costPrice || 0,
    };
}
