import { adjustPriceByDollar, adjustSimplePrices, samePrices, type PricePair } from "@/lib/dollarAdjustment";
import { getDailyUsdRateAt } from "@/services/exchangeRates/getDailyUsdRateAt";
import { getPricingSettings } from "@/services/settings/getPricingSettings";
import { getDollarParticipants, type DollarProduct } from "./getDollarParticipants";

export interface ComputedAdjustment {
    product: DollarProduct;
    isBundle: boolean;
    current: PricePair;
    next: PricePair;
    change: number;
    // Lo que se movió el dólar respecto del precio actual, sin redondeo
    rateChange: number;
}

export interface ComputedAdjustments {
    rate: { date: string; rate: number } | null;
    participants: number;
    adjustments: ComputedAdjustment[];
    skipped: { productId: string; name: string; reason: string }[];
}

const priceOf = (p: PricePair) => p.salePrice ?? p.regularPrice;

/**
 * Precios nuevos según el dólar de las 17 hs, en el orden en que hay que aplicarlos: si bajan,
 * primero los combos (para que no queden más caros que sus componentes) y si suben, al final.
 */
export async function computeDollarAdjustments(now = new Date()): Promise<ComputedAdjustments> {
    const [{ products, dealIds }, rate, settings] = await Promise.all([
        getDollarParticipants(now),
        getDailyUsdRateAt(now, now),
        getPricingSettings(),
    ]);
    const result: ComputedAdjustments = { rate, participants: products.length, adjustments: [], skipped: [] };
    if (!rate) return result;

    // Precio normal que tendría cada producto simple, para calcular el de los combos
    const nextRegular = new Map<string, number>();
    const currentRegular = new Map(products.map((p) => [p._id.toString(), p.regularPrice]));

    for (const product of products) {
        const productId = product._id.toString();
        const isBundle = product.type === "bundle";
        const skip = (reason: string) => result.skipped.push({ productId, name: product.name, reason });
        const base = product.dollarBase!;
        if (!base.rate) {
            skip("No se pudo obtener el dólar del día en que se puso su precio");
            continue;
        }
        if (dealIds.has(productId)) {
            skip("Está en la oferta del día: se ajusta cuando termine");
            continue;
        }

        const current: PricePair = { regularPrice: product.regularPrice, salePrice: product.salePrice || null };
        let next: PricePair | null;
        if (isBundle) {
            // El precio normal de un combo es la suma de sus componentes: sólo se ajusta su oferta
            if (!current.salePrice || !base.salePrice) continue;
            const delta = (product.bundleItems ?? []).reduce((sum, i) => {
                const id = String(i.productId);
                const after = nextRegular.get(id);
                return after === undefined ? sum : sum + (after - currentRegular.get(id)!) * i.quantity;
            }, 0);
            next = {
                regularPrice: current.regularPrice + delta,
                salePrice: adjustPriceByDollar(base.salePrice, base.rate, rate.rate, settings.priceRoundingStep),
            };
            if (next.salePrice === current.salePrice) continue;
            if (next.salePrice! >= next.regularPrice) next = null;
        } else {
            next = adjustSimplePrices(current, { ...base, rate: base.rate }, rate.rate, settings.priceRoundingStep);
            if (next) nextRegular.set(productId, next.regularPrice);
        }
        if (!next) {
            skip("El precio de oferta no quedaría por debajo del normal: ajustalo a mano");
            continue;
        }
        if (samePrices(current, next)) continue;
        const change = (priceOf(next) - priceOf(current)) / priceOf(current);
        const basePrice = current.salePrice ? base.salePrice! : base.regularPrice;
        const rateChange = (basePrice * rate.rate) / base.rate / priceOf(current) - 1;
        result.adjustments.push({ product, isBundle, current, next, change, rateChange });
    }

    const order = (a: ComputedAdjustment) => (a.change < 0 ? (a.isBundle ? 0 : 1) : a.isBundle ? 3 : 2);
    result.adjustments.sort((a, b) => order(a) - order(b) || Math.abs(b.change) - Math.abs(a.change));
    return result;
}
