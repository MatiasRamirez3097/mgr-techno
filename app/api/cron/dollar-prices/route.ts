import { NextRequest, NextResponse } from "next/server";
import { runAutomaticDollarAdjustment } from "@/services/pricing/dollar/runAutomaticDollarAdjustment";

export const maxDuration = 300;

// Vercel Cron (vercel.json), cada hora a los 20 minutos: después de que el cron de Invid guarda la
// cotización de las 17 hs. Trabaja una vez por día y sólo si el modo automático está prendido.
export async function GET(req: NextRequest) {
    if (
        !process.env.CRON_SECRET ||
        req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
    ) {
        return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    try {
        return NextResponse.json(await runAutomaticDollarAdjustment());
    } catch (error) {
        console.error("Error en el ajuste automático por dólar:", error);
        return NextResponse.json({ error: "Error en el ajuste automático por dólar" }, { status: 500 });
    }
}
