import { connectDB } from "@/lib/mongodb";
import { normalizeDocument, type RmaStatus } from "@/lib/rma/rma";
import { mapRmaCaseToDTO, type RmaCaseDoc } from "@/lib/mappers/rmaMapper";
import { RmaCaseModel } from "@/models/RmaCase";

export const RMA_TABS = {
    requested: { label: "Solicitudes", statuses: ["requested"] },
    active: { label: "En curso", statuses: ["open", "received", "diagnosing"] },
    supplier: { label: "En el proveedor", statuses: ["with_supplier"] },
    resolved: { label: "Para entregar", statuses: ["resolved"] },
    done: { label: "Terminados", statuses: ["closed", "cancelled"] },
} as const satisfies Record<string, { label: string; statuses: RmaStatus[] }>;
export type RmaTab = keyof typeof RMA_TABS;

const PAGE_SIZE = 50;

function escapeRegex(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Casos de una pestaña (más viejos primero mientras están abiertos) y cuántos hay en cada una. */
export async function listRmaCases(tab: RmaTab, page = 1, search = "") {
    await connectDB();
    const statuses = [...RMA_TABS[tab].statuses];
    const filter: Record<string, unknown> = { status: { $in: statuses } };

    const q = search.trim();
    if (q) {
        const rx = new RegExp(escapeRegex(q), "i");
        const doc = normalizeDocument(q);
        filter.$or = [
            { number: rx },
            { "customer.name": rx },
            { productName: rx },
            { serialNumber: rx },
            ...(doc ? [{ "customer.documentNormalized": doc }] : []),
        ];
    }

    const finished = tab === "done";
    const [docs, total, countRows] = await Promise.all([
        RmaCaseModel.find(filter)
            .select("-events")
            .sort({ createdAt: finished ? -1 : 1 })
            .skip((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
            .lean<RmaCaseDoc[]>(),
        RmaCaseModel.countDocuments(filter),
        RmaCaseModel.aggregate<{ _id: RmaStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    ]);

    const byStatus = new Map(countRows.map((r) => [r._id, r.n]));
    const counts = Object.fromEntries(
        Object.entries(RMA_TABS).map(([key, t]) => [key, t.statuses.reduce((sum, s) => sum + (byStatus.get(s) ?? 0), 0)]),
    ) as Record<RmaTab, number>;

    return {
        cases: docs.map((d) => mapRmaCaseToDTO(d)),
        total,
        pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
        counts,
    };
}

/** Casos de una unidad o de un pedido (para mostrarlos en la ficha del serial y en el pedido). */
export async function getRmaCasesFor(filter: { inventoryItemId?: string; orderId?: string }) {
    await connectDB();
    const docs = await RmaCaseModel.find(filter).select("-events").sort({ createdAt: -1 }).lean<RmaCaseDoc[]>();
    return docs.map((d) => mapRmaCaseToDTO(d));
}
