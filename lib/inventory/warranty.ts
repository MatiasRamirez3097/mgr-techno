/**
 * Garantía al cliente de una unidad vendida: meses del producto (o los de la configuración)
 * contados desde la venta (fecha de pago, o de alta del pedido).
 */

export type WarrantyStatus = {
    months: number;
    // De dónde salen los meses: el producto o la configuración
    source: "product" | "default";
    startsAt: Date;
    expiresAt: Date;
    active: boolean;
    // Días que faltan (negativo si ya venció)
    daysLeft: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Suma meses respetando fin de mes: 31/01 + 1 mes = 28/02 (o 29). */
export function addMonths(date: Date, months: number): Date {
    const result = new Date(date);
    const day = result.getDate();
    result.setDate(1);
    result.setMonth(result.getMonth() + months);
    const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
    result.setDate(Math.min(day, lastDay));
    return result;
}

export function computeWarranty(
    soldAt: Date,
    productMonths: number | null | undefined,
    defaultMonths: number,
    now: Date = new Date(),
): WarrantyStatus {
    const fromProduct = productMonths !== null && productMonths !== undefined;
    const months = fromProduct ? productMonths : defaultMonths;
    const expiresAt = addMonths(soldAt, months);
    return {
        months,
        source: fromProduct ? "product" : "default",
        startsAt: soldAt,
        expiresAt,
        active: now.getTime() < expiresAt.getTime(),
        daysLeft: Math.ceil((expiresAt.getTime() - now.getTime()) / DAY_MS),
    };
}
