/** Meses de garantía del proveedor tal como llegan del formulario (vacío = no cargada). */
export function parseWarrantyMonths(v: unknown): number | null {
    if (v === null || v === undefined || v === "") return null;
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n >= 0 && n <= 120 ? n : null;
}
