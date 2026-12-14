import type { Types } from "mongoose";
import { RMA_RESOLUTION_LABELS, RMA_STATUS_META, rmaAgeDays, type RmaResolution, type RmaStatus, type RmaUnitDestination } from "@/lib/rma/rma";
import type { PublicRmaStatusDTO, RmaCaseDTO } from "@/types/shared/rma";

export interface RmaCaseDoc {
    _id: Types.ObjectId;
    number: string;
    status: RmaStatus;
    origin: "store" | "admin";
    customer: {
        customerId?: Types.ObjectId | null;
        name: string;
        email?: string;
        phone?: string;
        document?: string;
        documentNormalized?: string;
    };
    orderId?: Types.ObjectId | null;
    productId?: Types.ObjectId | null;
    productName: string;
    inventoryItemId?: Types.ObjectId | null;
    serialNumber?: string;
    issue: string;
    accessories?: string;
    inWarranty?: boolean | null;
    warrantyExpiresAt?: Date | null;
    resolution?: RmaResolution | null;
    resolutionNote?: string;
    unitDestination?: RmaUnitDestination | null;
    replacementOrderId?: Types.ObjectId | null;
    receivedAt?: Date | null;
    resolvedAt?: Date | null;
    closedAt?: Date | null;
    createdAt: Date;
    events?: {
        _id: Types.ObjectId;
        type: "status" | "note";
        status?: RmaStatus | null;
        text?: string;
        actor?: string;
        public?: boolean;
        at: Date;
    }[];
}

const iso = (d?: Date | null) => (d ? new Date(d).toISOString() : null);
const id = (v?: Types.ObjectId | null) => (v ? String(v) : null);

export function mapRmaCaseToDTO(doc: RmaCaseDoc, now: Date = new Date()): RmaCaseDTO {
    const ended = doc.status === "closed" || doc.status === "cancelled" ? (doc.closedAt ?? null) : null;
    return {
        id: String(doc._id),
        number: doc.number,
        status: doc.status,
        origin: doc.origin,
        customer: {
            customerId: id(doc.customer?.customerId),
            name: doc.customer?.name ?? "",
            email: doc.customer?.email ?? "",
            phone: doc.customer?.phone ?? "",
            document: doc.customer?.document ?? "",
        },
        orderId: id(doc.orderId),
        productId: id(doc.productId),
        productName: doc.productName,
        inventoryItemId: id(doc.inventoryItemId),
        serialNumber: doc.serialNumber ?? "",
        issue: doc.issue,
        accessories: doc.accessories ?? "",
        inWarranty: doc.inWarranty ?? null,
        warrantyExpiresAt: iso(doc.warrantyExpiresAt),
        resolution: doc.resolution ?? null,
        resolutionNote: doc.resolutionNote ?? "",
        unitDestination: doc.unitDestination ?? null,
        replacementOrderId: id(doc.replacementOrderId),
        receivedAt: iso(doc.receivedAt),
        resolvedAt: iso(doc.resolvedAt),
        closedAt: iso(doc.closedAt),
        createdAt: new Date(doc.createdAt).toISOString(),
        ageDays: rmaAgeDays(new Date(doc.createdAt), ended, now),
        events: (doc.events ?? []).map((e) => ({
            id: String(e._id),
            type: e.type,
            status: e.status ?? null,
            text: e.text ?? "",
            actor: e.actor ?? "",
            public: Boolean(e.public),
            at: new Date(e.at).toISOString(),
        })),
    };
}

/** Vista del cliente: estados y notas públicas, sin datos internos. */
export function mapRmaCaseToPublicDTO(doc: RmaCaseDoc): PublicRmaStatusDTO {
    return {
        number: doc.number,
        status: doc.status,
        statusLabel: RMA_STATUS_META[doc.status].publicLabel,
        productName: doc.productName,
        serialNumber: doc.serialNumber ?? "",
        createdAt: new Date(doc.createdAt).toISOString(),
        resolution: doc.resolution ? RMA_RESOLUTION_LABELS[doc.resolution] : null,
        events: (doc.events ?? [])
            .filter((e) => e.type === "status" || e.public)
            .map((e) => ({
                statusLabel: e.type === "status" && e.status ? RMA_STATUS_META[e.status].publicLabel : null,
                // Las notas de un cambio de estado se muestran sólo si se marcaron públicas
                text: e.public ? (e.text ?? "") : "",
                at: new Date(e.at).toISOString(),
            })),
    };
}
