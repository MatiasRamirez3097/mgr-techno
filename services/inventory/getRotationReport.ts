import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models/Product";
import { InventoryItemModel } from "@/models/InventoryItem";
import { ProductDistributorLinkModel } from "@/models/ProductDistributorLink";
import { CUSTOM_PC_SYSTEM_SLUG } from "@/services/products/ensureCustomPcProduct";
import { hasDistributorStock } from "@/lib/distributors/productLinks";
import { LOT_COST_FIELDS, replacementCost, type LotCost } from "@/lib/inventory/lotCost";
import { getUsdExchangeRate } from "@/services/exchangeRates/getUsdExchangeRate";
import { evaluateRotation, type RotationLot } from "@/lib/inventory/rotation";
import {
    mapProductDistributorLinkToDTO,
    type ProductDistributorLinkDoc,
} from "@/lib/mappers/productDistributorLinkMapper";
import { compareWithReferences } from "@/lib/priceReview";
import { applyLocalCatalogPrices } from "@/services/distributors/links/applyLocalCatalogPrices";
import { getReferencesForProducts } from "@/services/priceReference/links/getReferencesForProducts";
import { getRotationSettings } from "@/services/settings/getRotationSettings";
import { getSalesByProduct } from "@/services/inventory/getSalesByProduct";
import { getPurchaseTaxRates } from "@/services/purchases/getPurchaseTaxRates";
import type { RotationReason, RotationReport, RotationRow } from "@/types/shared/stockRotation";

const DEFAULT_TAX_RATE = 10.5;
const DAY_MS = 24 * 60 * 60 * 1000;

interface ProductLean {
    _id: Types.ObjectId;
    name: string;
    sku?: string;
    image?: string;
    effectivePrice: number;
    taxRate?: number;
    availableStock?: number;
    reservedStock?: number;
    createdAt?: Date;
}

interface LotLean extends LotCost {
    productId: Types.ObjectId;
    purchaseId?: Types.ObjectId | null;
    remainingQuantity: number;
    createdAt: Date;
}

/**
 * "Stock a rotar": por cada producto con stock, ritmo de venta, antigüedad de sus unidades
 * (lotes de compra), costo inmovilizado y costo de reposición actual, con los motivos para
 * empujar su venta. Si está habilitado, también lo que se vende rápido y conviene reponer.
 */
export async function getRotationReport(now = new Date()): Promise<RotationReport> {
    await connectDB();
    const settings = await getRotationSettings();
    const windowStart = new Date(now.getTime() - settings.rotationSalesWindowDays * DAY_MS);
    // La última venta se busca hasta el umbral de "lento", que puede ir más atrás que la ventana
    const lookbackDays = Math.max(settings.rotationSalesWindowDays, settings.rotationSlowCoverageDays);
    const since = new Date(now.getTime() - lookbackDays * DAY_MS);

    const sales = await getSalesByProduct(since, windowStart);
    const soldIds = [...sales.entries()]
        .filter(([, s]) => s.units > 0)
        .map(([id]) => new Types.ObjectId(id));

    const products = await ProductModel.find(
        {
            type: { $ne: "bundle" },
            slug: { $ne: CUSTOM_PC_SYSTEM_SLUG },
            // Los que no controlan stock no tienen unidades reales que rotar
            manageStock: { $ne: false },
            // Con stock, o (para "reponer") vendido en la ventana
            $or: [
                { availableStock: { $gt: 0 } },
                ...(settings.rotationRestockEnabled ? [{ _id: { $in: soldIds } }] : []),
            ],
        },
        {
            name: 1, sku: 1, image: 1, effectivePrice: 1, taxRate: 1,
            availableStock: 1, reservedStock: 1, createdAt: 1,
        },
    ).lean<ProductLean[]>();

    const productIds = products.map((p) => p._id);
    const [lotDocs, linkDocs, referencesByProduct, usd] = await Promise.all([
        InventoryItemModel.find(
            { productId: { $in: productIds }, status: "available", remainingQuantity: { $gt: 0 } },
        )
            .select(`productId purchaseId remainingQuantity createdAt ${LOT_COST_FIELDS}`)
            .lean<LotLean[]>(),
        ProductDistributorLinkModel.find({ productId: { $in: productIds } }).lean<ProductDistributorLinkDoc[]>(),
        getReferencesForProducts(productIds),
        getUsdExchangeRate(),
    ]);
    const links = await applyLocalCatalogPrices(linkDocs.map(mapProductDistributorLinkToDTO));

    const taxRates = new Map(products.map((p) => [p._id.toString(), p.taxRate ?? DEFAULT_TAX_RATE]));
    const purchaseTaxRates = await getPurchaseTaxRates(lotDocs);
    const lotsByProduct = new Map<string, RotationLot[]>();
    for (const lot of lotDocs) {
        const key = lot.productId.toString();
        // El IVA con el que se cargó la compra; si no está, el del producto
        const taxRate =
            (lot.purchaseId && purchaseTaxRates.get(`${lot.purchaseId.toString()}:${key}`)) ??
            taxRates.get(key) ??
            DEFAULT_TAX_RATE;
        const today = replacementCost(lot, usd?.rate);
        lotsByProduct.set(key, [
            ...(lotsByProduct.get(key) ?? []),
            {
                receivedAt: new Date(lot.createdAt),
                remainingQuantity: lot.remainingQuantity,
                // Las compras se cargan sin IVA; los distribuidores, con IVA
                unitCost: lot.unitCost && lot.unitCost > 0 ? lot.unitCost * (1 + taxRate / 100) : null,
                unitCostToday: today ? today * (1 + taxRate / 100) : null,
            },
        ]);
    }

    // Mejor costo con stock por producto
    const bestCost = new Map<string, { price: number; distributor: string }>();
    const linkedCount = new Map<string, number>();
    for (const link of links) {
        linkedCount.set(link.productId, (linkedCount.get(link.productId) ?? 0) + 1);
        if (!link.available || !link.lastPrice || link.lastPrice <= 0) continue;
        if (!hasDistributorStock(link.lastStock, link.lastStockLabel)) continue;
        const prev = bestCost.get(link.productId);
        if (!prev || link.lastPrice < prev.price) {
            bestCost.set(link.productId, { price: link.lastPrice, distributor: link.distributor });
        }
    }

    const rows: RotationRow[] = [];
    for (const product of products) {
        const productId = product._id.toString();
        const sold = sales.get(productId);
        const best = bestCost.get(productId) ?? null;
        const effectivePrice = Number(product.effectivePrice) || 0;
        const references = referencesByProduct.get(productId) ?? [];
        const { bestReferencePrice, referenceDiff } = compareWithReferences(effectivePrice, references);
        // La tienda de ese precio (con stock primero, igual que compareWithReferences)
        const referenceSource = bestReferencePrice
            ? ([...references]
                  .sort((a, b) => Number(b.inStock) - Number(a.inStock))
                  .find((r) => r.available && r.price === bestReferencePrice)?.sourceShortLabel ?? null)
            : null;
        const linkedDistributors = linkedCount.get(productId) ?? 0;
        const metrics = evaluateRotation(
            {
                availableStock: product.availableStock ?? 0,
                reservedStock: product.reservedStock ?? 0,
                productCreatedAt: product.createdAt ? new Date(product.createdAt) : null,
                unitsSold: sold?.units ?? 0,
                lastSaleAt: sold?.lastSaleAt ?? null,
                lots: lotsByProduct.get(productId) ?? [],
                replacementCost: best?.price ?? null,
                hasDistributorLinks: linkedDistributors > 0,
                referenceDiff,
                now,
            },
            settings,
        );
        if (metrics.reasons.length === 0) continue;

        rows.push({
            productId,
            name: product.name,
            sku: product.sku || "",
            image: product.image || null,
            effectivePrice,
            availableStock: Math.max(0, product.availableStock ?? 0),
            unitsSold: sold?.units ?? 0,
            lastSaleAt: sold ? new Date(sold.lastSaleAt).toISOString() : null,
            replacementCost: best?.price ?? null,
            replacementDistributor: best?.distributor ?? null,
            linkedDistributors,
            referencePrice: bestReferencePrice,
            referenceSource,
            referenceDiff,
            ...metrics,
        });
    }

    // Primero lo que más plata tiene parada
    rows.sort((a, b) => b.stockCost - a.stockCost || (b.oldestAgeDays ?? 0) - (a.oldestAgeDays ?? 0));

    const byReason: Record<RotationReason, number> = {
        slow: 0,
        old: 0,
        cheaper_replacement: 0,
        competitor_cheaper: 0,
        no_supplier: 0,
        restock: 0,
    };
    for (const row of rows) for (const r of row.reasons) byReason[r]++;
    const toRotate = rows.filter((r) => r.reasons.some((x) => x !== "restock"));

    return {
        settings,
        rows,
        summary: {
            toRotate: toRotate.length,
            stockCost: Math.round(toRotate.reduce((s, r) => s + r.stockCost, 0)),
            stockCostToday: Math.round(toRotate.reduce((s, r) => s + r.stockCostToday, 0)),
            byReason,
        },
    };
}
