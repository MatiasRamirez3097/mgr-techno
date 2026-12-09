import { NextResponse } from "next/server";
import { getInstagramStatus, subscribeInstagramWebhook } from "@/services/instagram/instagramAccess";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

// Suscribe la cuenta a los avisos de comentarios (para responder por DM)
export async function POST() {
    if (!(await getAdminSession())) return unauthorized();
    try {
        await subscribeInstagramWebhook();
        return NextResponse.json({ success: true, status: await getInstagramStatus() });
    } catch (error) {
        return instagramErrorResponse(error, "Error suscribiendo la cuenta a los comentarios");
    }
}
