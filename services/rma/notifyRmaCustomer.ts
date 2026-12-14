import type { Types } from "mongoose";
import { sendRmaStatusEmail } from "@/lib/email";
import { buildRmaEmail } from "@/lib/rma/rmaEmail";
import { RMA_STATUS_META, type RmaResolution, type RmaStatus } from "@/lib/rma/rma";
import { RmaCaseModel } from "@/models/RmaCase";

interface NotifiableCase {
    _id: Types.ObjectId | string;
    number: string;
    productName?: string;
    serialNumber?: string;
    resolution?: RmaResolution | null;
    customer?: { name?: string; email?: string };
}

/**
 * Avisa al cliente por email el estado del caso y lo deja anotado (nota interna). No tira error:
 * si falla el envío también se anota, para que se vea en el caso y se le avise por otro medio.
 * Devuelve true si agregó una nota al caso.
 */
export async function notifyRmaCustomer(rma: NotifiableCase, status: RmaStatus, publicNote = "") {
    const to = rma.customer?.email?.trim();
    if (!to) return false;
    const content = buildRmaEmail({
        number: rma.number,
        customerName: rma.customer?.name ?? "",
        productName: rma.productName ?? "",
        serialNumber: rma.serialNumber ?? "",
        status,
        resolution: rma.resolution ?? null,
        publicNote,
    });
    if (!content) return false;

    let text: string;
    try {
        await sendRmaStatusEmail(to, content, {
            number: rma.number,
            productName: rma.productName ?? "",
            serialNumber: rma.serialNumber ?? "",
        });
        text = `Email enviado a ${to}: ${RMA_STATUS_META[status].publicLabel}`;
    } catch (error) {
        console.error(`Error enviando el email del caso ${rma.number}:`, error);
        text = `No se pudo enviar el email a ${to} (${RMA_STATUS_META[status].publicLabel}): avisale por otro medio`;
    }
    try {
        await RmaCaseModel.updateOne(
            { _id: rma._id },
            { $push: { events: { type: "note", text, actor: "sistema", public: false, at: new Date() } } },
        );
    } catch (error) {
        console.error("Error anotando el email del caso:", error);
        return false;
    }
    return true;
}
