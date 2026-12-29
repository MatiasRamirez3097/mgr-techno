import { connectDB } from "@/lib/mongodb";
import { isValidRateDate } from "@/lib/money/dailyRate";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import { ExchangeRateHistoryModel } from "@/models/ExchangeRateHistory";
import { getUsdExchangeRate } from "./getUsdExchangeRate";

const HISTORY_URL = "https://api.argentinadatos.com/v1/cotizaciones/dolares/oficial";

/**
 * Dólar oficial (venta) de un día AAAA-MM-DD. Hoy (o una fecha futura) usa la cotización vigente;
 * un día pasado, la guardada o la de la serie histórica, que queda guardada.
 */
export async function getUsdRateForDate(date: string, now = new Date()): Promise<number | null> {
    if (!isValidRateDate(date)) return null;
    if (date >= todayInStoreTimeZone(now)) return (await getUsdExchangeRate())?.rate ?? null;

    await connectDB();
    const stored = await ExchangeRateHistoryModel.findById(date).lean<{ sell: number }>();
    if (stored) return stored.sell;

    try {
        const response = await fetch(`${HISTORY_URL}/${date.replaceAll("-", "/")}`, {
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const sell = Number(data.venta);
        if (!(sell > 1)) throw new Error("Respuesta sin cotización de venta");

        await ExchangeRateHistoryModel.updateOne(
            { _id: date },
            { $setOnInsert: { buy: Number(data.compra) || sell, sell, source: "argentinadatos.com (oficial)" } },
            { upsert: true },
        );
        return sell;
    } catch (error) {
        console.error(`Error obteniendo la cotización del ${date}:`, error);
        return null;
    }
}
