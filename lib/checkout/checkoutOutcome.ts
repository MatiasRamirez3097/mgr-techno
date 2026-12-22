export type CheckoutOutcome =
    | "bank_transfer" // falta que el cliente transfiera
    | "cash" // se coordina el pago
    | "approved" // tarjeta: pago aprobado
    | "pending" // tarjeta: Mercado Pago todavía lo está procesando
    | "failed"; // tarjeta: rechazado o el cliente volvió sin pagar

/**
 * Qué mostrar al terminar el checkout. `status` es el parámetro que agrega Mercado
 * Pago al volver a la tienda; llega repetido (array) si la URL ya lo traía, y vale
 * "null" si el cliente volvió sin pagar.
 */
export function getCheckoutOutcome({
    method,
    paymentStatus,
    status,
}: {
    method?: string;
    paymentStatus?: string;
    status?: string | string[];
}): CheckoutOutcome {
    if (method === "bank_transfer") return "bank_transfer";
    if (method === "cash") return "cash";
    // El webhook puede haber confirmado el pago antes de que el cliente vuelva
    if (paymentStatus === "paid") return "approved";

    const last = Array.isArray(status) ? status[status.length - 1] : status;
    if (last === "approved") return "approved";
    if (last === "rejected" || last === "null") return "failed";
    return "pending";
}
