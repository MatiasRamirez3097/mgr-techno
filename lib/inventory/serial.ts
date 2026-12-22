/**
 * Números de serie: se guardan tal como se cargaron (`serialNumber`) y además normalizados
 * (`serialNormalized`) para comparar y buscar sin depender de mayúsculas, espacios o guiones.
 */

/** Mayúsculas y sólo letras y números: "abc-12 3" → "ABC123". */
export function normalizeSerial(value: string | null | undefined): string {
    return (value ?? "")
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
}

/** Mínimo de caracteres normalizados para buscar por prefijo (evita traer medio inventario). */
export const SERIAL_PREFIX_MIN_LENGTH = 4;

/**
 * Devuelve los seriales repetidos de una lista (comparando normalizados), con el valor
 * tal como vino. Vacíos se ignoran.
 */
export function findDuplicateSerials(serials: string[]): string[] {
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const serial of serials) {
        const key = normalizeSerial(serial);
        if (!key) continue;
        if (seen.has(key)) duplicates.push(serial.trim());
        else seen.add(key);
    }
    return duplicates;
}

export const SERIAL_EVENT_TYPES = [
    "received",
    "allocated",
    "allocation_reverted",
    "edited",
    "marked_defective",
    "marked_available",
    "registered",
    "rma_received",
    "rma_returned",
    "rma_to_stock",
    "rma_defective",
    "rma_sent_supplier",
    "rma_back_from_supplier",
    "rma_kept_by_supplier",
    "rma_supplier_replacement",
] as const;

export type SerialEventType = (typeof SERIAL_EVENT_TYPES)[number];

export const SERIAL_EVENT_LABELS: Record<SerialEventType, string> = {
    received: "Ingresó por compra",
    allocated: "Asignado a un pedido",
    allocation_reverted: "Asignación revertida",
    edited: "Serial corregido",
    marked_defective: "Marcado defectuoso",
    marked_available: "Vuelto a disponible",
    registered: "Serial cargado sobre stock existente",
    rma_received: "Ingresó por garantía",
    rma_returned: "Devuelto al cliente (garantía)",
    rma_to_stock: "Volvió a stock (garantía)",
    rma_defective: "Quedó defectuoso (garantía)",
    rma_sent_supplier: "Enviado al proveedor (garantía)",
    rma_back_from_supplier: "Volvió del proveedor",
    rma_kept_by_supplier: "El proveedor se quedó con la unidad",
    rma_supplier_replacement: "Ingresó como reemplazo del proveedor",
};

export const SERIAL_STATUS_META: Record<string, { label: string; color: string }> = {
    available: { label: "En stock", color: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
    reserved: { label: "Reservado", color: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
    sold: { label: "Vendido", color: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
    defective: { label: "Defectuoso", color: "bg-red-500/15 text-red-300 border-red-500/30" },
    rma: { label: "En garantía", color: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
    returned_to_supplier: { label: "Devuelto al proveedor", color: "bg-gray-500/15 text-gray-300 border-gray-500/30" },
};

/** Link a la ficha de un serial en el panel (busca por el serial). */
export const serialHref = (serial: string) => `/admin/inventory/serials?q=${encodeURIComponent(serial)}`;
