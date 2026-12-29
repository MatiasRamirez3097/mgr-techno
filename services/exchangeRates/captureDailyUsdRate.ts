import { connectDB } from "@/lib/mongodb";
import { isDailyRateReady } from "@/lib/money/dailyRate";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import { ExchangeRateModel } from "@/models/ExchangeRate";
import { ExchangeRateHistoryModel } from "@/models/ExchangeRateHistory";

/**
 * Guarda la cotización de las 17 hs como la del día. La llama el cron horario después de refrescar
 * la cotización; antes de las 17, si la consulta falló o si ya está guardada, no hace nada.
 */
export async function captureDailyUsdRate(now = new Date()): Promise<boolean> {
    await connectDB();
    const current = await ExchangeRateModel.findById("USD_OFICIAL").lean<{
        buy: number;
        sell: number;
        source: string;
        fetchedAt: Date;
    }>();
    if (!current || !isDailyRateReady(new Date(current.fetchedAt), now)) return false;

    const result = await ExchangeRateHistoryModel.updateOne(
        { _id: todayInStoreTimeZone(now) },
        { $setOnInsert: { buy: current.buy, sell: current.sell, source: current.source } },
        { upsert: true },
    );
    return result.upsertedCount > 0;
}
