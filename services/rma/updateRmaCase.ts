import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { RMA_STATUS_META, canTransition, suggestedUnitDestination } from "@/lib/rma/rma";
import { addRmaNoteSchema, updateRmaStatusSchema } from "@/lib/validators/rmaSchema";
import { mapRmaCaseToDTO, type RmaCaseDoc } from "@/lib/mappers/rmaMapper";
import { RmaCaseModel } from "@/models/RmaCase";
import { receiveRmaUnit, releaseRmaUnit } from "./rmaInventory";
import { notifyRmaCustomer } from "./notifyRmaCustomer";

async function loadCase(id: string) {
    if (!mongoose.isValidObjectId(id)) throw new BusinessError("Caso no encontrado", 404);
    const doc = await RmaCaseModel.findById(id).lean<RmaCaseDoc | null>();
    if (!doc) throw new BusinessError("Caso no encontrado", 404);
    return doc;
}

/**
 * Cambia el estado de un caso siguiendo el flujo (lib/rma/rma.ts). Al recibir el equipo la
 * unidad pasa a "rma"; al resolver (o cancelar con el equipo en el local) sale hacia su destino.
 */
export async function updateRmaStatus(id: string, data: unknown, actor: string) {
    const parsed = updateRmaStatusSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);
    const { status, note, notePublic, notifyCustomer, resolution, unitDestination } = parsed.data;

    await connectDB();
    const current = await loadCase(id);
    if (!canTransition(current.status, status)) {
        throw new BusinessError(
            `No se puede pasar de "${RMA_STATUS_META[current.status].label}" a "${RMA_STATUS_META[status].label}"`,
            409,
        );
    }

    const now = new Date();
    const set: Record<string, unknown> = { status };
    if (status === "received") set.receivedAt = now;
    if (status === "resolved") {
        set.resolution = resolution;
        set.resolutionNote = note;
        set.resolvedAt = now;
        set.unitDestination = unitDestination ?? suggestedUnitDestination(resolution!);
    }
    if (status === "closed" || status === "cancelled") set.closedAt = now;

    const session = await mongoose.startSession();
    try {
        let updated: RmaCaseDoc | null = null;
        await session.withTransaction(async () => {
            updated = await RmaCaseModel.findOneAndUpdate(
                { _id: current._id, status: current.status },
                {
                    $set: set,
                    $push: { events: { type: "status", status, text: note, public: notePublic, actor, at: now } },
                },
                { returnDocument: "after", session },
            ).lean<RmaCaseDoc | null>();
            if (!updated) throw new BusinessError("El caso cambió mientras tanto; recargá", 409);

            if (status === "received") await receiveRmaUnit(current, actor, session);
            if (status === "resolved") await releaseRmaUnit(current, set.unitDestination as never, actor, session);
            // Cancelado con el equipo en el local: se le devuelve al cliente
            if (status === "cancelled") await releaseRmaUnit(current, "customer", actor, session);
        });
        // El email va después de confirmar el cambio: si falla, el estado ya quedó guardado
        if (notifyCustomer && (await notifyRmaCustomer(updated!, status, notePublic ? note : ""))) {
            return mapRmaCaseToDTO(await loadCase(id));
        }
        return mapRmaCaseToDTO(updated!);
    } finally {
        await session.endSession();
    }
}

/** Agrega un comentario al caso (interno, o visible para el cliente en la consulta). */
export async function addRmaNote(id: string, data: unknown, actor: string) {
    const parsed = addRmaNoteSchema.safeParse(data);
    if (!parsed.success) throw new BusinessError(parsed.error.issues[0]?.message || "Datos inválidos", 400);

    await connectDB();
    const current = await loadCase(id);
    const updated = await RmaCaseModel.findByIdAndUpdate(
        current._id,
        { $push: { events: { type: "note", text: parsed.data.text, public: parsed.data.public, actor, at: new Date() } } },
        { returnDocument: "after" },
    ).lean<RmaCaseDoc | null>();
    if (!updated) throw new BusinessError("Caso no encontrado", 404);
    return mapRmaCaseToDTO(updated);
}

export async function getRmaCase(id: string) {
    await connectDB();
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await RmaCaseModel.findById(id).lean<RmaCaseDoc | null>();
    return doc ? mapRmaCaseToDTO(doc) : null;
}
