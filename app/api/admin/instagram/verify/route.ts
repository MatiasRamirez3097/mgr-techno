import { NextResponse } from "next/server";
import { getInstagramStatus, verifyInstagramConnection } from "@/services/instagram/instagramAccess";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

// Verifica la conexión: consulta a Meta qué cuenta de Instagram corresponde al token
export async function POST() {
    if (!(await getAdminSession())) return unauthorized();
    try {
        await verifyInstagramConnection();
        return NextResponse.json({ success: true, status: await getInstagramStatus() });
    } catch (error) {
        return instagramErrorResponse(error, "Error verificando la conexión con Instagram");
    }
}
