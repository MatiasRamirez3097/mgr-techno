import { RMA_STATUS_META, type RmaResolution, type RmaStatus } from "@/lib/rma/rma";

// Cómo se le cuenta al cliente cada resolución
const RESOLUTION_TEXT: Record<RmaResolution, string> = {
    repaired: "tu equipo ya está reparado.",
    replaced: "vamos a entregarte un equipo nuevo en reemplazo.",
    refunded: "vamos a devolverte el dinero de la compra.",
    credit_note: "vamos a emitirte una nota de crédito por la compra.",
    no_fault: "revisamos el equipo y no encontramos la falla: funciona correctamente.",
    rejected: "revisamos el equipo y la falla no está cubierta por la garantía.",
};

/** Estados en los que se le avisa al cliente por email (revisión y cierre no, son pasos internos). */
export const RMA_EMAIL_STATUSES: RmaStatus[] = ["requested", "open", "received", "with_supplier", "resolved", "cancelled"];

export function rmaStatusNotifies(status: RmaStatus) {
    return RMA_EMAIL_STATUSES.includes(status);
}

export interface RmaEmailData {
    number: string;
    customerName: string;
    productName: string;
    serialNumber: string;
    status: RmaStatus;
    resolution?: RmaResolution | null;
    // Nota visible para el cliente que acompaña el cambio
    publicNote?: string;
}

export interface RmaEmailContent {
    subject: string;
    title: string;
    paragraphs: string[];
}

/** Asunto y texto del email de un cambio de estado (null = ese estado no se avisa). */
export function buildRmaEmail(data: RmaEmailData): RmaEmailContent | null {
    if (!rmaStatusNotifies(data.status)) return null;
    const greeting = data.customerName ? `Hola ${data.customerName.split(" ")[0]},` : "Hola,";
    const product = data.productName || "tu equipo";
    const p: string[] = [];

    switch (data.status) {
        case "requested":
            p.push(
                `${greeting} recibimos tu solicitud de garantía por ${product}.`,
                "La vamos a revisar y te avisamos por este medio cómo seguir. No traigas ni envíes el equipo hasta que la aceptemos.",
            );
            break;
        case "open":
            p.push(
                `${greeting} aceptamos tu solicitud de garantía por ${product}.`,
                `Podés traer el equipo al local o enviarlo, con sus accesorios y el número de caso ${data.number} a la vista.`,
            );
            break;
        case "received":
            p.push(`${greeting} ya tenemos ${product} en el local. Lo vamos a revisar y te contamos el resultado.`);
            break;
        case "with_supplier":
            p.push(
                `${greeting} enviamos ${product} al fabricante para que lo revise.`,
                "Esta etapa depende de sus tiempos; te avisamos apenas tengamos novedades.",
            );
            break;
        case "resolved":
            p.push(
                `${greeting} ${data.resolution ? RESOLUTION_TEXT[data.resolution] : `tu caso por ${product} ya está resuelto.`}`,
                "Nos vamos a comunicar para coordinar la entrega, o podés escribirnos.",
            );
            break;
        case "cancelled":
            p.push(`${greeting} cerramos tu caso de garantía por ${product} sin resolución.`);
            break;
    }
    if (data.publicNote?.trim()) p.push(data.publicNote.trim());

    return {
        subject: `Garantía ${data.number}: ${RMA_STATUS_META[data.status].publicLabel}`,
        title: RMA_STATUS_META[data.status].publicLabel,
        paragraphs: p,
    };
}
