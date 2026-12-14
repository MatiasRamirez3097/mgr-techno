// Campos que revisa la tarea programada de datos de productos (tools/product-data-review) y
// lógica pura para compararlos y aplicarlos. Peso en kg y medidas en cm: son los de la caja con la
// que se despacha (los usa la cotización de Andreani), no los del producto.

export const PRODUCT_DATA_FIELDS = ["weight", "dimensions", "gtin", "mpn", "brand"] as const;
export type ProductDataField = (typeof PRODUCT_DATA_FIELDS)[number];

export const PRODUCT_DATA_FIELD_LABELS: Record<ProductDataField, string> = {
    weight: "Peso",
    dimensions: "Medidas",
    gtin: "GTIN / EAN",
    mpn: "MPN (código del fabricante)",
    brand: "Marca",
};

export interface Dimensions {
    length: number;
    width: number;
    height: number;
}

/** Valores de los campos revisados; los que faltan no se cargaron (o no se propone cambiarlos). */
export interface ProductDataValues {
    weight?: number;
    dimensions?: Dimensions;
    gtin?: string;
    mpn?: string;
    /** Nombre de la marca */
    brand?: string;
}

export type FieldDecision = "new" | "keep";
export type FieldDecisions = Partial<Record<ProductDataField, FieldDecision>>;

const round = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals;

const normalizeCode = (value: string | undefined) => (value ?? "").replace(/\s+/g, "").toUpperCase();
const normalizeText = (value: string | undefined) => (value ?? "").trim().toLowerCase();

/** Valores actuales del producto en el formato de la revisión (0 o vacío = sin cargar). */
export function currentProductData(product: {
    weight?: number | null;
    dimensions?: Partial<Dimensions> | null;
    gtin?: string | null;
    mpn?: string | null;
    brandName?: string | null;
}): ProductDataValues {
    const d = product.dimensions;
    const hasDimensions = Boolean(d?.length && d?.width && d?.height);
    return {
        weight: product.weight && product.weight > 0 ? product.weight : undefined,
        dimensions: hasDimensions ? { length: d!.length!, width: d!.width!, height: d!.height! } : undefined,
        gtin: product.gtin?.trim() || undefined,
        mpn: product.mpn?.trim() || undefined,
        brand: product.brandName?.trim() || undefined,
    };
}

/** Si el valor propuesto es igual al actual (con tolerancia de redondeo y sin distinguir mayúsculas). */
export function isSameValue(field: ProductDataField, current: ProductDataValues, proposed: ProductDataValues): boolean {
    switch (field) {
        case "weight":
            return current.weight !== undefined && round(current.weight, 2) === round(proposed.weight ?? 0, 2);
        case "dimensions": {
            const a = current.dimensions;
            const b = proposed.dimensions;
            if (!a || !b) return false;
            return (["length", "width", "height"] as const).every((k) => round(a[k], 1) === round(b[k], 1));
        }
        case "gtin":
        case "mpn":
            return normalizeCode(current[field]) === normalizeCode(proposed[field]);
        case "brand":
            return normalizeText(current.brand) === normalizeText(proposed.brand);
    }
}

/** Campos propuestos que cambian algo respecto de lo actual. */
export function changedFields(current: ProductDataValues, proposed: ProductDataValues): ProductDataField[] {
    return PRODUCT_DATA_FIELDS.filter((field) => proposed[field] !== undefined && !isSameValue(field, current, proposed));
}

/** Deja sólo los campos que cambian (para guardar la propuesta sin ruido). */
export function pickChanges(current: ProductDataValues, proposed: ProductDataValues): ProductDataValues {
    const result: ProductDataValues = {};
    for (const field of changedFields(current, proposed)) {
        (result as Record<string, unknown>)[field] = proposed[field];
    }
    return result;
}

/**
 * Valores a guardar en el producto según lo elegido por campo. Sin decisión explícita se usa el
 * valor nuevo (así funciona la aplicación automática, cuando no se exige aprobación).
 */
export function valuesToApply(proposed: ProductDataValues, decisions: FieldDecisions = {}): ProductDataValues {
    const result: ProductDataValues = {};
    for (const field of PRODUCT_DATA_FIELDS) {
        if (proposed[field] === undefined) continue;
        if ((decisions[field] ?? "new") === "keep") continue;
        (result as Record<string, unknown>)[field] = proposed[field];
    }
    return result;
}
