import { normalizeSerial } from "./serial";

/**
 * Lógica pura de la migración de seriales cargados antes del historial
 * (services/serials/migrateSerialHistory.ts).
 */

export type BackfillItem = {
    id: string;
    productId: string;
    serialNumber: string;
    serialNormalized?: string | null;
    purchaseId?: string | null;
    saleId?: string | null;
    createdAt: Date;
};

export type ExistingEvent = { inventoryItemId: string; type: string; orderId?: string | null };

export type ReconstructedEvent = {
    inventoryItemId: string;
    productId: string;
    serialNumber: string;
    type: "received" | "allocated";
    purchaseId: string | null;
    orderId: string | null;
    at: Date;
};

/**
 * Asigna el serial normalizado a cada unidad. Si dos unidades del mismo producto quedan
 * iguales al normalizar, ninguna de las repetidas recibe valor (el índice único fallaría)
 * y se informan para corregir a mano.
 */
export function planNormalization(items: BackfillItem[]) {
    const updates: { id: string; serialNormalized: string }[] = [];
    const conflicts: { productId: string; serialNormalized: string; serials: string[] }[] = [];

    const groups = new Map<string, BackfillItem[]>();
    for (const item of items) {
        const normalized = normalizeSerial(item.serialNumber);
        if (!normalized) continue;
        const key = `${item.productId}::${normalized}`;
        groups.set(key, [...(groups.get(key) ?? []), item]);
    }

    for (const [key, group] of groups) {
        const normalized = key.split("::")[1];
        if (group.length > 1) {
            conflicts.push({
                productId: group[0].productId,
                serialNormalized: normalized,
                serials: group.map((i) => i.serialNumber),
            });
            continue;
        }
        if (group[0].serialNormalized !== normalized) {
            updates.push({ id: group[0].id, serialNormalized: normalized });
        }
    }

    return { updates, conflicts };
}

/**
 * Eventos que faltan en el historial: el ingreso por compra (fecha de recepción de la
 * compra, o alta de la unidad) y la asignación al pedido actual (fecha de asignación del
 * pedido, o su alta). No duplica los que ya existen.
 */
export function planReconstructedEvents(
    items: BackfillItem[],
    existing: ExistingEvent[],
    purchaseReceivedAt: Map<string, Date | null>,
    orderAllocatedAt: Map<string, Date>,
): ReconstructedEvent[] {
    const hasReceived = new Set<string>();
    const hasAllocated = new Set<string>();
    for (const event of existing) {
        if (event.type === "received") hasReceived.add(event.inventoryItemId);
        if (event.type === "allocated" && event.orderId) hasAllocated.add(`${event.inventoryItemId}::${event.orderId}`);
    }

    const events: ReconstructedEvent[] = [];
    for (const item of items) {
        const base = { inventoryItemId: item.id, productId: item.productId, serialNumber: item.serialNumber };
        if (!hasReceived.has(item.id)) {
            events.push({
                ...base,
                type: "received",
                purchaseId: item.purchaseId ?? null,
                orderId: null,
                at: (item.purchaseId && purchaseReceivedAt.get(item.purchaseId)) || item.createdAt,
            });
        }
        if (item.saleId && !hasAllocated.has(`${item.id}::${item.saleId}`)) {
            const at = orderAllocatedAt.get(item.saleId);
            if (at) {
                events.push({ ...base, type: "allocated", purchaseId: null, orderId: item.saleId, at });
            }
        }
    }
    return events;
}
