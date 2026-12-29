import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import {
    dailyRateDateAt,
    resolveDollarParticipation,
    type DollarBase,
    type DollarCategoryNode,
} from "@/lib/dollarAdjustment";
import { CategoryModel } from "@/models/Category";
import { ProductModel } from "@/models/Product";
import { StoreSettingsModel } from "@/models/StoreSettings";
import { getActiveDailyDeal } from "@/services/dailyDeals/getActiveDailyDeal";
import { getDailyUsdRateAt } from "@/services/exchangeRates/getDailyUsdRateAt";
import { CUSTOM_PC_SYSTEM_SLUG } from "@/services/products/ensureCustomPcProduct";

export interface DollarProduct {
    _id: Types.ObjectId;
    name: string;
    sku?: string;
    image?: string;
    type?: string;
    regularPrice: number;
    salePrice?: number | null;
    categories?: Types.ObjectId[];
    bundleItems?: { productId: Types.ObjectId; quantity: number }[];
    dollarAdjust?: boolean | null;
    dollarBase?: DollarBase | null;
}

/**
 * Productos publicados o privados que participan del ajuste por dólar, con su precio base completo.
 * Al que todavía no tiene base (nunca se le cambió el precio desde que existe el ajuste) se le
 * toma el precio actual y el dólar de ahora. Un combo participa si participa alguno de sus componentes.
 */
export async function getDollarParticipants(
    now = new Date(),
): Promise<{ products: DollarProduct[]; dealIds: Set<string> }> {
    await connectDB();
    const [settings, categoryDocs, all, deal] = await Promise.all([
        StoreSettingsModel.findById("store", { dollarAdjustDefault: 1 }).lean<{ dollarAdjustDefault?: boolean }>(),
        CategoryModel.find({}, { parentId: 1, dollarAdjust: 1 }).lean<
            { _id: Types.ObjectId; parentId?: Types.ObjectId | null; dollarAdjust?: boolean | null }[]
        >(),
        ProductModel.find(
            { status: { $in: ["publish", "private"] }, slug: { $ne: CUSTOM_PC_SYSTEM_SLUG }, regularPrice: { $gt: 0 } },
            {
                name: 1, sku: 1, image: 1, type: 1, regularPrice: 1, salePrice: 1, categories: 1,
                bundleItems: 1, dollarAdjust: 1, dollarBase: 1,
            },
        ).lean<DollarProduct[]>(),
        getActiveDailyDeal(now),
    ]);
    const dealIds = new Set(deal?.productIds ?? []);
    const categories = new Map<string, DollarCategoryNode>(
        categoryDocs.map((c) => [
            c._id.toString(),
            { id: c._id.toString(), parentId: c.parentId?.toString() ?? null, dollarAdjust: c.dollarAdjust },
        ]),
    );
    const participates = (p: DollarProduct) =>
        resolveDollarParticipation(
            { dollarAdjust: p.dollarAdjust, categoryIds: (p.categories ?? []).map(String) },
            categories,
            settings?.dollarAdjustDefault ?? false,
        );

    const simple = all.filter((p) => p.type !== "bundle" && participates(p));
    const simpleIds = new Set(simple.map((p) => p._id.toString()));
    const bundles = all.filter(
        (p) =>
            p.type === "bundle" &&
            (p.dollarAdjust ?? (p.bundleItems ?? []).some((i) => simpleIds.has(String(i.productId)))),
    );
    const products = [...simple, ...bundles];
    await completeBases(products, dealIds, now);
    return { products, dealIds };
}

/** Crea el precio base que falte y busca el dólar de los que todavía no lo tienen. */
async function completeBases(products: DollarProduct[], dealIds: Set<string>, now: Date) {
    const missing = products.filter((p) => !p.dollarBase);
    if (missing.length > 0) {
        for (const p of missing) {
            p.dollarBase = {
                regularPrice: p.regularPrice,
                // El precio de una oferta del día no es un precio propio
                salePrice: dealIds.has(p._id.toString()) ? null : p.salePrice || null,
                at: now,
                rate: null,
            };
        }
        await ProductModel.bulkWrite(
            missing.map((p) => ({
                updateOne: {
                    filter: { _id: p._id, dollarBase: null },
                    update: { $set: { dollarBase: p.dollarBase } },
                    timestamps: false,
                },
            })),
            { ordered: false },
        );
    }

    const pending = products.filter((p) => !p.dollarBase!.rate);
    const rates = new Map<string, number | null>();
    for (const p of pending) {
        const at = new Date(p.dollarBase!.at);
        const day = dailyRateDateAt(at);
        if (!rates.has(day)) rates.set(day, (await getDailyUsdRateAt(at, now))?.rate ?? null);
        p.dollarBase!.rate = rates.get(day)!;
    }
    const resolved = pending.filter((p) => p.dollarBase!.rate);
    if (resolved.length > 0) {
        await ProductModel.bulkWrite(
            resolved.map((p) => ({
                updateOne: {
                    // `at` identifica el base: si el precio cambió mientras tanto, no se pisa
                    filter: { _id: p._id, "dollarBase.at": p.dollarBase!.at },
                    update: { $set: { "dollarBase.rate": p.dollarBase!.rate } },
                    timestamps: false,
                },
            })),
            { ordered: false },
        );
    }
}
