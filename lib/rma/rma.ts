/**
 * Casos de RMA (garantía): estados, transiciones y resoluciones. Sin dependencias de DB,
 * para usar en servicios, panel y tienda.
 */

export const RMA_STATUSES = [
    "requested", // pedido desde la tienda, falta aceptarlo
    "open", // aceptado, falta recibir el equipo
    "received", // el equipo está en el local
    "diagnosing", // en revisión técnica
    "with_supplier", // enviado al proveedor (PR de RMA con proveedor)
    "resolved", // hay resolución; falta entregar o cerrar
    "closed",
    "cancelled",
] as const;
export type RmaStatus = (typeof RMA_STATUSES)[number];

export const RMA_STATUS_META: Record<RmaStatus, { label: string; publicLabel: string; color: string }> = {
    requested: {
        label: "Solicitado",
        publicLabel: "Solicitud recibida",
        color: "text-amber-300 bg-amber-400/10 border-amber-400/30",
    },
    open: {
        label: "Aceptado",
        publicLabel: "Aceptado: esperamos el equipo",
        color: "text-sky-300 bg-sky-400/10 border-sky-400/30",
    },
    received: {
        label: "Recibido",
        publicLabel: "Equipo recibido",
        color: "text-blue-300 bg-blue-400/10 border-blue-400/30",
    },
    diagnosing: {
        label: "En revisión",
        publicLabel: "En revisión técnica",
        color: "text-violet-300 bg-violet-400/10 border-violet-400/30",
    },
    with_supplier: {
        label: "En el proveedor",
        publicLabel: "En revisión con el fabricante",
        color: "text-fuchsia-300 bg-fuchsia-400/10 border-fuchsia-400/30",
    },
    resolved: {
        label: "Resuelto",
        publicLabel: "Resuelto",
        color: "text-emerald-300 bg-emerald-400/10 border-emerald-400/30",
    },
    closed: { label: "Cerrado", publicLabel: "Finalizado", color: "text-gray-300 bg-gray-400/10 border-gray-400/30" },
    cancelled: { label: "Cancelado", publicLabel: "Cancelado", color: "text-red-300 bg-red-400/10 border-red-400/30" },
};

/** Flujo habitual: a qué estados se puede pasar desde cada uno. */
const TRANSITIONS: Record<RmaStatus, RmaStatus[]> = {
    requested: ["open", "received", "cancelled"],
    open: ["received", "cancelled"],
    received: ["diagnosing", "resolved", "cancelled"],
    diagnosing: ["resolved", "cancelled"],
    // Se entra y se sale con el envío y la devolución del proveedor (services/rma/supplierRma.ts)
    with_supplier: [],
    resolved: ["closed"],
    closed: [],
    cancelled: [],
};

export function getNextRmaStatuses(status: RmaStatus): RmaStatus[] {
    return TRANSITIONS[status] ?? [];
}

export function canTransition(from: RmaStatus, to: RmaStatus): boolean {
    return getNextRmaStatuses(from).includes(to);
}

export const ACTIVE_RMA_STATUSES: RmaStatus[] = ["requested", "open", "received", "diagnosing", "with_supplier", "resolved"];

export const RMA_RESOLUTIONS = ["repaired", "replaced", "refunded", "credit_note", "no_fault", "rejected"] as const;
export type RmaResolution = (typeof RMA_RESOLUTIONS)[number];

export const RMA_RESOLUTION_LABELS: Record<RmaResolution, string> = {
    repaired: "Reparado",
    replaced: "Reemplazado por otro",
    refunded: "Devolución del dinero",
    credit_note: "Nota de crédito",
    no_fault: "Sin falla",
    rejected: "Rechazado (fuera de garantía o mal uso)",
};

/**
 * Adónde va la unidad recibida al resolver:
 * - customer: vuelve al cliente (reparada, sin falla o rechazada); sigue vendida.
 * - stock: vuelve a la venta (devolución de producto sano).
 * - defective: queda como defectuosa, fuera de stock (reemplazo o devolución con falla).
 */
export const RMA_UNIT_DESTINATIONS = ["customer", "stock", "defective"] as const;
export type RmaUnitDestination = (typeof RMA_UNIT_DESTINATIONS)[number];

export const RMA_UNIT_DESTINATION_LABELS: Record<RmaUnitDestination, string> = {
    customer: "Vuelve al cliente",
    stock: "Vuelve a stock para la venta",
    defective: "Queda como defectuosa",
};

/** Destino sugerido para la unidad según la resolución. */
export function suggestedUnitDestination(resolution: RmaResolution): RmaUnitDestination {
    if (resolution === "replaced" || resolution === "refunded" || resolution === "credit_note") return "defective";
    return "customer";
}

/** Estados desde los que se puede mandar la unidad al proveedor. */
export const SENDABLE_TO_SUPPLIER: RmaStatus[] = ["received", "diagnosing"];

export const SUPPLIER_OUTCOMES = ["repaired", "replaced", "credit", "rejected"] as const;
export type SupplierOutcome = (typeof SUPPLIER_OUTCOMES)[number];

export const SUPPLIER_OUTCOME_LABELS: Record<SupplierOutcome, string> = {
    repaired: "Devolvió la misma unidad reparada",
    replaced: "La cambió por otra unidad (serial nuevo)",
    credit: "Dio nota de crédito (se quedó con la unidad)",
    rejected: "Rechazó la garantía (devolvió la unidad)",
};

export function formatRmaNumber(seq: number): string {
    return `RMA-${String(seq).padStart(4, "0")}`;
}

/** Número de caso como lo escriba el cliente: "rma-12", "12" o "0012" → "RMA-0012". */
export function normalizeRmaNumber(value: string): string {
    const clean = value.toUpperCase().replace(/\s+/g, "");
    if (/^RMA-\d+$/.test(clean)) return formatRmaNumber(Number(clean.slice(4)));
    if (/^\d+$/.test(clean)) return formatRmaNumber(Number(clean));
    return clean;
}

/** Documento sin puntos, guiones ni espacios, para comparar lo que escribe el cliente. */
export function normalizeDocument(value: string | null | undefined): string {
    return (value ?? "").replace(/[^0-9a-z]/gi, "").toUpperCase();
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Días desde que se abrió el caso (hasta el cierre si ya terminó). */
export function rmaAgeDays(createdAt: Date, endedAt: Date | null = null, now: Date = new Date()): number {
    return Math.max(0, Math.floor(((endedAt ?? now).getTime() - createdAt.getTime()) / DAY_MS));
}
