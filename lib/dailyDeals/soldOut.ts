/**
 * Producto agotado: sin stock disponible para vender. Mismo criterio que `isAvailable` del
 * producto (stock disponible mayor a cero; sin dato cuenta como cero).
 */
export function isSoldOut(availableStock: number | null | undefined): boolean {
    return (availableStock ?? 0) <= 0;
}

/**
 * Ordena los productos de la oferta del día: primero los que tienen stock y después los agotados,
 * respetando dentro de cada parte el orden recibido (el del sorteo).
 */
export function sortDealProducts<T extends { availableStock?: number | null }>(products: T[]): T[] {
    return [...products.filter((p) => !isSoldOut(p.availableStock)), ...products.filter((p) => isSoldOut(p.availableStock))];
}
