import { NextResponse } from "next/server";
import { getInstagramStatus, subscribeInstagramWebhook } from "@/services/instagram/instagramAccess";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

// Suscribe la cuenta a los avisos de comentarios y mensajes (para responder por DM)
export async function POST() {
    if (!(await getAdminSession())) return unauthorized();
    try {
        const { warning } = await subscribeInstagramWebhook();
        return NextResponse.json({ success: true, warning, status: await getInstagramStatus() });
    } catch (error) {
        return instagramErrorResponse(error, "Error suscribiendo la cuenta a los comentarios");
    }
}
