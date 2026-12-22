import type { MaintenanceSettingsDTO } from "@/types/shared/settings";

export const DEFAULT_MAINTENANCE_SETTINGS: MaintenanceSettingsDTO = {
    enabled: false,
    title: "Volvemos pronto",
    message:
        "¡Hola! La tienda está en pausa por unos días. No te preocupes, volvemos pronto para seguir ofreciéndote el mejor hardware.",
    returnDate: "",
    contactText:
        "Si tenés una consulta urgente sobre un pedido en curso, escribinos por WhatsApp.",
    showWhatsapp: true,
};

export const MAINTENANCE_CHECKOUT_MESSAGE =
    "La tienda está en pausa y por ahora no toma pedidos. Escribinos por WhatsApp si necesitás ayuda.";

// Páginas que siguen andando en mantenimiento: entrar a la cuenta (si no, el admin
// podría quedar afuera) y la vuelta de Mercado Pago de un pago en curso
const OPEN_PATHS = [
    "/login",
    "/forgot-password",
    "/reset-password",
    "/checkout/success",
];

export const isOpenDuringMaintenance = (pathname: string) =>
    OPEN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** "Volvemos el martes 5 de enero". Si la fecha ya pasó no se muestra. */
export function getReturnLabel(returnDate: string, now: Date = new Date()): string {
    if (!returnDate) return "Volvemos pronto";
    const today = now.toLocaleDateString("en-CA", {
        timeZone: "America/Argentina/Buenos_Aires",
    });
    if (returnDate < today) return "Volvemos pronto";
    if (returnDate === today) return "Volvemos hoy";
    const label = new Date(`${returnDate}T12:00:00Z`).toLocaleDateString("es-AR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: "UTC",
    });
    return `Volvemos el ${label.replace(",", "")}`;
}
