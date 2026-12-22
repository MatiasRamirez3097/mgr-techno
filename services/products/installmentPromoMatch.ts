/**
 * Filtro de Mongo para productos con la promo de cuotas vigente (activada y
 * sin fecha de fin, o con la fecha todavía por delante). Misma regla que
 * hasActiveInstallmentPromo en lib/pricing.ts.
 */
export function activeInstallmentPromoMatch(now: Date = new Date()) {
    return {
        installmentPromo: true,
        $or: [
            { installmentPromoEndsAt: null },
            { installmentPromoEndsAt: { $gt: now } },
        ],
    };
}
