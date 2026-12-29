import { Types, isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models/Product";
import { InventoryItemModel } from "@/models/InventoryItem";
import { ProductDistributorLinkModel } from "@/models/ProductDistributorLink";
import { hasDistributorStock } from "@/lib/distributors/productLinks";
import {
    mapProductDistributorLinkToDTO,
    type ProductDistributorLinkDoc,
} from "@/lib/mappers/productDistributorLinkMapper";
import { LOT_COST_FIELDS, replacementCost, type LotCost } from "@/lib/inventory/lotCost";
import { getUsdExchangeRate } from "@/services/exchangeRates/getUsdExchangeRate";
import { STOCK_COST_SOURCE, STOCK_REPLACEMENT_COST_SOURCE, type QuoteCostOption } from "@/lib/quotes/costOptions";
import { applyLocalCatalogPrices } from "@/services/distributors/links/applyLocalCatalogPrices";
import { getPurchaseTaxRates } from "@/services/purchases/getPurchaseTaxRates";

const DEFAULT_TAX_RATE = 10.5;
const MAX_PRODUCTS = 200;

interface LotLean extends LotCost {
    productId: Types.ObjectId;
    purchaseId?: Types.ObjectId | null;
    remainingQuantity: number;
    createdAt: Date;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Costos posibles de productos propios para un presupuesto: el del stock propio (el lote más
 * viejo con unidades, como se asigna FIFO, pasado a c/IVA) y el de cada distribuidor vinculado
 * (último costo visto, ya con IVA). Por producto; los que no tienen ninguno no aparecen.
 */
export async function getQuoteCostOptions(productIds: string[]): Promise<Record<string, QuoteCostOption[]>> {
    const ids = [...new Set(productIds.filter((id) => isValidObjectId(id)))].slice(0, MAX_PRODUCTS);
    if (ids.length === 0) return {};
    await connectDB();

    const objectIds = ids.map((id) => new Types.ObjectId(id));
    const [products, lotDocs, linkDocs] = await Promise.all([
        ProductModel.find({ _id: { $in: objectIds } }, { taxRate: 1 }).lean<
            { _id: Types.ObjectId; taxRate?: number }[]
        >(),
        InventoryItemModel.find(
            { productId: { $in: objectIds }, status: "available", remainingQuantity: { $gt: 0 } },
        )
            .select(`productId purchaseId remainingQuantity createdAt ${LOT_COST_FIELDS}`)
            .sort({ createdAt: 1 })
            .lean<LotLean[]>(),
        ProductDistributorLinkModel.find({ productId: { $in: objectIds } }).lean<ProductDistributorLinkDoc[]>(),
    ]);
    const [links, purchaseTaxRates, usd] = await Promise.all([
        applyLocalCatalogPrices(linkDocs.map(mapProductDistributorLinkToDTO)),
        getPurchaseTaxRates(lotDocs),
        getUsdExchangeRate(),
    ]);
    const taxRates = new Map(products.map((p) => [p._id.toString(), p.taxRate ?? DEFAULT_TAX_RATE]));

    const result: Record<string, QuoteCostOption[]> = {};
    const push = (productId: string, option: QuoteCostOption) => {
        (result[productId] ??= []).push(option);
    };

    // Stock propio: costo del lote más viejo con costo cargado y unidades totales disponibles
    const stockByProduct = new Map<string, { cost: number | null; replacement: number | null; units: number }>();
    for (const lot of lotDocs) {
        const key = lot.productId.toString();
        const entry = stockByProduct.get(key) ?? { cost: null, replacement: null, units: 0 };
        entry.units += lot.remainingQuantity;
        if (entry.cost === null && lot.unitCost && lot.unitCost > 0) {
            const taxRate =
                (lot.purchaseId && purchaseTaxRates.get(`${lot.purchaseId.toString()}:${key}`)) ??
                taxRates.get(key) ??
                DEFAULT_TAX_RATE;
            entry.cost = round2(lot.unitCost * (1 + taxRate / 100));
            const today = replacementCost(lot, usd?.rate);
            entry.replacement = today ? round2(today * (1 + taxRate / 100)) : null;
        }
        stockByProduct.set(key, entry);
    }
    for (const [productId, { cost, replacement, units }] of stockByProduct) {
        if (!cost) continue;
        push(productId, {
            source: STOCK_COST_SOURCE,
            cost,
            inStock: true,
            stockLabel: `${units} u.`,
        });
        if (replacement) {
            push(productId, {
                source: STOCK_REPLACEMENT_COST_SOURCE,
                cost: replacement,
                inStock: true,
                stockLabel: null,
            });
        }
    }

    for (const link of links) {
        if (!link.available || !link.lastPrice || link.lastPrice <= 0) continue;
        push(link.productId, {
            source: link.distributor,
            cost: round2(link.lastPrice),
            inStock: hasDistributorStock(link.lastStock, link.lastStockLabel),
            stockLabel: link.lastStockLabel ?? (link.lastStock != null ? `${link.lastStock} u.` : null),
        });
    }

    for (const options of Object.values(result)) {
        // Primero el stock propio (histórico y a dólar de hoy); después, los distribuidores por costo
        const order = (o: QuoteCostOption) =>
            o.source === STOCK_COST_SOURCE ? 0 : o.source === STOCK_REPLACEMENT_COST_SOURCE ? 1 : 2;
        options.sort((a, b) => order(a) - order(b) || a.cost - b.cost);
    }
    return result;
}
