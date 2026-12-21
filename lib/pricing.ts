type PriceInput = {
    regularPrice: number;
    salePrice?: number | null;
};

// Valor por defecto del recargo de Mercado Pago (%). El vigente se edita en
// /admin/settings y se lee con getStoreSettings() / useStoreSettings().
export const DEFAULT_MP_SURCHARGE_PERCENT = 25;

export function getFinalPrice({ regularPrice, salePrice }: PriceInput) {
    return salePrice != null && salePrice < regularPrice
        ? salePrice
        : regularPrice;
}

/**
 * Precio con recargo de Mercado Pago. Única fuente de verdad: la usan tanto
 * el checkout (lo que ve el cliente) como createOrder (lo que se cobra).
 */
export function applyPaymentSurcharge(
    price: number,
    surchargePercent = DEFAULT_MP_SURCHARGE_PERCENT,
) {
    return Math.round(price * (1 + surchargePercent / 100));
}

export function getListPrice(
    price: number,
    surchargePercent = DEFAULT_MP_SURCHARGE_PERCENT,
) {
    return applyPaymentSurcharge(price, surchargePercent);
}

export function getProductListPrice(
    p: PriceInput,
    surchargePercent = DEFAULT_MP_SURCHARGE_PERCENT,
) {
    return getListPrice(p.regularPrice, surchargePercent);
}

export function getListPriceFinal(
    price: number,
    surchargePercent = DEFAULT_MP_SURCHARGE_PERCENT,
) {
    return applyPaymentSurcharge(price, surchargePercent);
}

export function getProductListPriceFinal(
    p: PriceInput,
    surchargePercent = DEFAULT_MP_SURCHARGE_PERCENT,
) {
    return getListPriceFinal(getFinalPrice(p), surchargePercent);
}

export function getPriceNoTax(price: number, taxRate = 1.21) {
    return Math.round(price / taxRate);
}

export function getPricing(
    { regularPrice, salePrice }: PriceInput,
    surchargePercent = DEFAULT_MP_SURCHARGE_PERCENT,
) {
    const finalPrice = getFinalPrice({ regularPrice, salePrice });
    return {
        finalPrice,
        listPrice: getListPrice(regularPrice, surchargePercent),
        listPriceFinal: getListPriceFinal(
            salePrice ? salePrice : regularPrice,
            surchargePercent,
        ),
        priceNoTax: getPriceNoTax(finalPrice),
        isOnSale: !!salePrice && salePrice < regularPrice,
    };
}

// =====================================================================
// PROMO "3 CUOTAS SIN INTERÉS AL PRECIO DE CONTADO"
// =====================================================================
// Un producto con la promo vigente se cobra con Mercado Pago al mismo precio
// que en efectivo (sin el recargo). Las cuotas sin interés ya las absorbe la
// cuenta de Mercado Pago; el recargo se calcula por ítem, así que en un carrito
// mixto los productos sin promo pagan el precio de lista habitual.

export type InstallmentPromoInput = {
    installmentPromo?: boolean | null;
    installmentPromoEndsAt?: Date | string | null;
};

export const INSTALLMENT_PROMO_COUNT = 3;

const AR_OFFSET = "-03:00";

/** La promo está vigente: activada y sin fecha de fin, o antes de que termine. */
export function hasActiveInstallmentPromo(
    p: InstallmentPromoInput,
    now: Date = new Date(),
) {
    if (!p.installmentPromo) return false;
    if (!p.installmentPromoEndsAt) return true;
    const endsAt = new Date(p.installmentPromoEndsAt).getTime();
    if (Number.isNaN(endsAt)) return true;
    return endsAt > now.getTime();
}

/** Recargo de Mercado Pago (%) que le corresponde a un producto. */
export function getMercadoPagoSurchargePercentFor(
    p: InstallmentPromoInput,
    surchargePercent = DEFAULT_MP_SURCHARGE_PERCENT,
    now: Date = new Date(),
) {
    return hasActiveInstallmentPromo(p, now) ? 0 : surchargePercent;
}

/**
 * Precio unitario al pagar con Mercado Pago, partiendo del precio de contado
 * (ya con la oferta aplicada, si la hay). Lo usan el checkout y createOrder.
 */
export function getMercadoPagoUnitPrice(
    cashPrice: number,
    p: InstallmentPromoInput,
    surchargePercent = DEFAULT_MP_SURCHARGE_PERCENT,
    now: Date = new Date(),
) {
    return applyPaymentSurcharge(
        cashPrice,
        getMercadoPagoSurchargePercentFor(p, surchargePercent, now),
    );
}

/**
 * Fecha de fin de la promo a partir de un "AAAA-MM-DD" del formulario: vale
 * hasta el final de ese día en hora argentina. Vacío o inválido → sin fecha.
 */
export function parseInstallmentPromoEndsAt(value: unknown): Date | null {
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }
    if (typeof value !== "string" || !value.trim()) return null;
    const v = value.trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(v)
        ? new Date(`${v}T23:59:59.999${AR_OFFSET}`)
        : new Date(v);
    return Number.isNaN(date.getTime()) ? null : date;
}

/** "AAAA-MM-DD" en hora argentina, para el input de fecha del formulario. */
export function formatInstallmentPromoEndsAtInput(
    value: Date | string | null | undefined,
) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-CA", {
        timeZone: "America/Argentina/Buenos_Aires",
    });
}

/**
 * Lo que le queda a la tienda de una venta con la promo de cuotas, después de lo
 * que descuenta Mercado Pago (comisión + financiación de las cuotas).
 */
export function getInstallmentPromoNetPrice(cashPrice: number, feePercent: number) {
    return Math.round(cashPrice * (1 - feePercent / 100));
}
