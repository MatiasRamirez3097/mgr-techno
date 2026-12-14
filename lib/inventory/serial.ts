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
] as const;

export type SerialEventType = (typeof SERIAL_EVENT_TYPES)[number];

export const SERIAL_EVENT_LABELS: Record<SerialEventType, string> = {
    received: "Ingresó por compra",
    allocated: "Asignado a un pedido",
    allocation_reverted: "Asignación revertida",
    edited: "Serial corregido",
    marked_defective: "Marcado defectuoso",
    marked_available: "Vuelto a disponible",
};
