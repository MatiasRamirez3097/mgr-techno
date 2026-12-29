import {
    mapProductDistributorLinkToDTO,
    type ProductDistributorLinkDoc,
} from "@/lib/mappers/productDistributorLinkMapper";
import { hasDistributorStock } from "@/lib/distributors/productLinks";
import { comparePriceWithCosts, resolveMargins } from "@/lib/priceReview";
import { ProductDistributorLinkModel } from "@/models/ProductDistributorLink";
import { applyLocalCatalogPrices } from "@/services/distributors/links/applyLocalCatalogPrices";
import { getCategoryMargins } from "@/services/pricing/getCategoryMargins";
import { getPricingSettings } from "@/services/settings/getPricingSettings";
import type { ProductDistributorLinkDTO } from "@/types/shared/distributorLink";
import type { DollarAdjustmentPreview } from "@/types/shared/dollarAdjustment";
import { computeDollarAdjustments } from "./computeDollarAdjustments";

/** Simulación del ajuste por dólar: precio actual, nuevo y margen que quedaría. No cambia precios. */
export async function getDollarAdjustmentPreview(now = new Date()): Promise<DollarAdjustmentPreview> {
    const { rate, participants, adjustments, skipped } = await computeDollarAdjustments(now);

    const [settings, categoryList, linkDocs] = await Promise.all([
        getPricingSettings(),
        getCategoryMargins(),
        ProductDistributorLinkModel.find({ productId: { $in: adjustments.map((a) => a.product._id) } }).lean<
            ProductDistributorLinkDoc[]
        >(),
    ]);
    const categories = new Map(categoryList.map((c) => [c.id, c]));
    const links = new Map<string, ProductDistributorLinkDTO[]>();
    for (const link of await applyLocalCatalogPrices(linkDocs.map(mapProductDistributorLinkToDTO))) {
        links.set(link.productId, [...(links.get(link.productId) ?? []), link]);
    }

    return {
        rate: rate?.rate ?? null,
        rateDate: rate?.date ?? null,
        participants,
        skipped,
        rows: adjustments.map(({ product, isBundle, current, next, change }) => {
            const productId = product._id.toString();
            const margins = resolveMargins((product.categories ?? []).map(String), categories, settings);
            const nextPrice = next.salePrice ?? next.regularPrice;
            const { margin, marginStatus } = comparePriceWithCosts({
                effectivePrice: nextPrice,
                costs: (links.get(productId) ?? []).map((l) => ({
                    distributor: l.distributor,
                    price: l.lastPrice,
                    inStock: hasDistributorStock(l.lastStock, l.lastStockLabel),
                    available: l.available,
                })),
                ...margins,
                roundingStep: settings.priceRoundingStep,
            });
            return {
                productId,
                name: product.name,
                sku: product.sku ?? "",
                image: product.image || null,
                isBundle,
                current,
                next,
                currentPrice: current.salePrice ?? current.regularPrice,
                nextPrice,
                change,
                baseRate: product.dollarBase!.rate!,
                baseAt: new Date(product.dollarBase!.at).toISOString(),
                margin,
                marginStatus,
            };
        }),
    };
}
