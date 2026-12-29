import { todayInStoreTimeZone } from "@/lib/utils/orderDate";

// La cotización "del día" es la de las 17 hs de Argentina: una sola por día
export const DAILY_RATE_HOUR = 17;

/** Instante de las 17 hs de Argentina del día de `now`. */
export function dailyRateCutoff(now: Date): Date {
    return new Date(`${todayInStoreTimeZone(now)}T${DAILY_RATE_HOUR}:00:00-03:00`);
}

/** Si la cotización consultada en `fetchedAt` sirve como la de las 17 hs del día de `now`. */
export function isDailyRateReady(fetchedAt: Date, now: Date): boolean {
    const cutoff = dailyRateCutoff(now);
    return now >= cutoff && fetchedAt >= cutoff;
}

/** Fecha AAAA-MM-DD existente (descarta 2026-02-30) y posterior al inicio de la serie histórica. */
export function isValidRateDate(date: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "2011-01-03") return false;
    const parsed = new Date(`${date}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}
