import { NextResponse } from "next/server";
import { getInstagramStatus, refreshInstagramTokenIfNeeded } from "@/services/instagram/instagramAccess";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

// Renueva el token ahora y verifica la conexión
export async function POST() {
    if (!(await getAdminSession())) return unauthorized();
    try {
        await refreshInstagramTokenIfNeeded({ force: true });
        return NextResponse.json({ success: true, status: await getInstagramStatus() });
    } catch (error) {
        return instagramErrorResponse(error, "Error renovando el token de Instagram");
    }
}
