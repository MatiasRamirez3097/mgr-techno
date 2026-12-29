import { NextRequest, NextResponse } from "next/server";
import { syncInvidCatalog } from "@/services/distributors/invid/syncInvidCatalog";
import { syncPcmoddCatalog } from "@/services/distributors/pcmodd/syncPcmoddCatalog";
import { getUsdExchangeRate } from "@/services/exchangeRates/getUsdExchangeRate";
import { captureDailyUsdRate } from "@/services/exchangeRates/captureDailyUsdRate";
import { runDailyDeals } from "@/services/dailyDeals/runDailyDeals";
import { autoPublishDailyDeals } from "@/services/instagram/autoPublishDailyDeals";

// Recorrer el catálogo completo lleva unas 15 páginas secuenciales
export const maxDuration = 300;

// Llamado por Vercel Cron (vercel.json) cada hora; Vercel envía `Authorization: Bearer <CRON_SECRET>`.
// También lee la hoja de PCMODD (un solo pedido; si falta PCMODD_SHEET_URL, se saltea)
export async function GET(req: NextRequest) {
    if (
        !process.env.CRON_SECRET ||
        req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
    ) {
        return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const [usd, invid, pcmodd] = await Promise.all([
        getUsdExchangeRate({ forceRefresh: true }),
        syncInvidCatalog(),
        syncPcmoddCatalog(),
    ]);

    // La cotización de las 17 hs queda como la del día (historial)
    await captureDailyUsdRate().catch((error) => {
        console.error("Error guardando la cotización del día:", error);
    });

    // Respaldo del cron de ofertas del día (00:00): si no corrió, termina la de ayer y genera la
    // de hoy con los costos recién actualizados. Si ya está hecho, no hace nada.
    const dailyDeals = await runDailyDeals().catch((error) => {
        console.error("Error en el respaldo de ofertas del día:", error);
        return null;
    });

    // Respaldo de la publicación automática en Instagram (si la oferta se generó tarde)
    const instagram = await autoPublishDailyDeals().catch((error) => {
        console.error("Error en el respaldo de Instagram:", error instanceof Error ? error.message : error);
        return null;
    });

    return NextResponse.json({ usdRate: usd?.rate ?? null, invid, pcmodd, dailyDeals, instagram });
}
