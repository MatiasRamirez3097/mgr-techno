import { NextRequest, NextResponse } from "next/server";
import { autoPublishDailyDeals } from "@/services/instagram/autoPublishDailyDeals";
import { refreshInstagramInsights } from "@/services/instagram/refreshInstagramInsights";

export const maxDuration = 300;

// Vercel Cron a las 00:30 de Argentina (03:30 UTC, vercel.json): publica el carrusel de las ofertas
// del día si está activado y actualiza las métricas de los posts. El token no vence, así que no hay que renovarlo. Vercel envía
// `Authorization: Bearer <CRON_SECRET>`.
export async function GET(req: NextRequest) {
    if (
        !process.env.CRON_SECRET ||
        req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
    ) {
        return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    if (!process.env.INSTAGRAM_ACCESS_TOKEN?.trim()) {
        return NextResponse.json({ skipped: "Instagram no está configurado" });
    }

    const dailyDeals = await autoPublishDailyDeals().catch((error) => {
        console.error("Error publicando las ofertas del día en Instagram:", error instanceof Error ? error.message : error);
        return null;
    });
    const insights = await refreshInstagramInsights().catch((error) => {
        console.error("Error trayendo las métricas de Instagram:", error instanceof Error ? error.message : error);
        return null;
    });
    return NextResponse.json({ dailyDeals, insights });
}
