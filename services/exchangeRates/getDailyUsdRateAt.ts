import { connectDB } from "@/lib/mongodb";
import { dailyRateDateAt } from "@/lib/dollarAdjustment";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import { ExchangeRateHistoryModel } from "@/models/ExchangeRateHistory";
import { getUsdRateForDate } from "./getUsdRateForDate";

const DAY_MS = 24 * 60 * 60 * 1000;
// Hasta cuántos días atrás sirve una cotización guardada si falta la del día
const MAX_AGE_DAYS = 7;

/** Dólar de las 17 hs que regía en un momento. No varía durante el día. */
export async function getDailyUsdRateAt(at: Date, now = new Date()): Promise<{ date: string; rate: number } | null> {
    await connectDB();
    let date = dailyRateDateAt(at);
    // Pasadas las 17 pero todavía sin guardar la de hoy: sigue rigiendo la de ayer
    if (date === todayInStoreTimeZone(now) && !(await ExchangeRateHistoryModel.exists({ _id: date }))) {
        date = todayInStoreTimeZone(new Date(now.getTime() - DAY_MS));
    }
    const rate = await getUsdRateForDate(date, now);
    if (rate) return { date, rate };

    const oldest = new Date(new Date(`${date}T12:00:00Z`).getTime() - MAX_AGE_DAYS * DAY_MS).toISOString().slice(0, 10);
    const last = await ExchangeRateHistoryModel.findOne({ _id: { $lte: date, $gte: oldest } })
        .sort({ _id: -1 })
        .lean<{ _id: string; sell: number }>();
    return last ? { date: last._id, rate: last.sell } : null;
}
