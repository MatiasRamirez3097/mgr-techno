import { NextRequest, NextResponse } from "next/server";
import { runStorySchedule } from "@/services/instagram/storyQueue";
import { refreshInstagramInsights } from "@/services/instagram/refreshInstagramInsights";

// Cada historia tarda unos segundos en generarse y procesarse; se publican hasta 2 por pasada
export const maxDuration = 120;

// Vercel Cron cada 5 minutos (vercel.json): programa y publica las historias de las ofertas del
// día y actualiza las métricas de las historias antes de que venzan. Vercel envía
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

    const stories = await runStorySchedule().catch((error) => {
        console.error("Error con las historias programadas de Instagram:", error instanceof Error ? error.message : error);
        return null;
    });
    const insights = await refreshInstagramInsights({ storiesOnly: true }).catch((error) => {
        console.error("Error trayendo las métricas de las historias:", error instanceof Error ? error.message : error);
        return null;
    });
    return NextResponse.json({ stories, insights });
}
