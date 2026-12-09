import { NextRequest, NextResponse } from "next/server";
import { refreshInstagramTokenIfNeeded, recordInstagramError } from "@/services/instagram/instagramAccess";
import { autoPublishDailyDeals } from "@/services/instagram/autoPublishDailyDeals";

export const maxDuration = 120;

// Vercel Cron a las 00:30 de Argentina (03:30 UTC, vercel.json): renueva el token de Instagram
// (dura 60 días; se renueva una vez por semana) y publica el carrusel de las ofertas del día si
// está activado. Vercel envía `Authorization: Bearer <CRON_SECRET>`.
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

    const token = await refreshInstagramTokenIfNeeded().catch(async (error) => {
        console.error("Error renovando el token de Instagram:", error instanceof Error ? error.message : error);
        await recordInstagramError(error).catch(() => {});
        return "error" as const;
    });
    const dailyDeals = await autoPublishDailyDeals().catch((error) => {
        console.error("Error publicando las ofertas del día en Instagram:", error instanceof Error ? error.message : error);
        return null;
    });
    return NextResponse.json({ token, dailyDeals });
}
