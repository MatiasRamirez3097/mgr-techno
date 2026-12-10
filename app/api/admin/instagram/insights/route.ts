import { NextResponse } from "next/server";
import { refreshInstagramInsights } from "@/services/instagram/refreshInstagramInsights";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

// Hasta 60 posts, con dos o tres consultas a Meta cada uno
export const maxDuration = 120;

// Actualiza ya las métricas de Instagram de los posts (el cron diario también lo hace)
export async function POST() {
    if (!(await getAdminSession())) return unauthorized();
    try {
        return NextResponse.json({ success: true, result: await refreshInstagramInsights() });
    } catch (error) {
        return instagramErrorResponse(error, "Error trayendo las métricas de Instagram");
    }
}
