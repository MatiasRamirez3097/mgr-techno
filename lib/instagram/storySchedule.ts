/**
 * Programación de las historias de las ofertas del día: una por producto, separadas por un
 * intervalo, para volver a aparecer primero en las historias de los seguidores varias veces en el
 * día. Lógica pura (la hora es la de Argentina, UTC-3 sin horario de verano).
 */

export const DEFAULT_STORIES_START_TIME = "10:00";
export const DEFAULT_STORIES_INTERVAL_MINUTES = 60;
export const MIN_STORIES_INTERVAL_MINUTES = 10;
export const MAX_STORIES_INTERVAL_MINUTES = 360;
// Una historia por producto de la oferta (como el carrusel, hasta 10)
export const MAX_SCHEDULED_STORIES = 10;

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const STORE_UTC_OFFSET = "-03:00";

/** Fecha y hora de la tienda (YYYY-MM-DD + HH:mm) como instante. */
export function storeDateTime(date: string, time: string): Date {
    return new Date(`${date}T${time}:00${STORE_UTC_OFFSET}`);
}

/**
 * Horarios de publicación: desde la hora de inicio (o desde `now`, si ya pasó), uno cada
 * `intervalMinutes`. Con `startNow` arranca en `now` (programación a mano).
 */
export function scheduleTimes({
    date,
    startTime,
    intervalMinutes,
    count,
    now,
    startNow = false,
}: {
    date: string;
    startTime: string;
    intervalMinutes: number;
    count: number;
    now: Date;
    startNow?: boolean;
}): Date[] {
    const start = storeDateTime(date, startTime);
    const base = startNow || start.getTime() < now.getTime() ? now.getTime() : start.getTime();
    return Array.from({ length: count }, (_, i) => new Date(base + i * intervalMinutes * 60_000));
}

/** ¿Ya es la hora de empezar a publicar las historias de ese día? */
export const isStoriesStartReached = (date: string, startTime: string, now: Date) =>
    now.getTime() >= storeDateTime(date, startTime).getTime();

/** "HH:mm" en la hora de la tienda */
export function storeTime(date: Date): string {
    return date.toLocaleTimeString("es-AR", {
        timeZone: "America/Argentina/Buenos_Aires",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
}
