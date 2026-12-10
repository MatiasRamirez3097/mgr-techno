import { NextResponse } from "next/server";
import { z } from "zod";
import { cancelPendingStories, scheduleDailyDealStories } from "@/services/instagram/storyQueue";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

const bodySchema = z.object({ action: z.enum(["schedule", "cancel"]) });

// Historias de las ofertas del día: programarlas ya (desde ahora, con el intervalo) o cancelar las pendientes
export async function POST(req: Request) {
    const session = await getAdminSession();
    if (!session) return unauthorized();
    try {
        const { action } = bodySchema.parse(await req.json());
        if (action === "cancel") return NextResponse.json({ success: true, cancelled: await cancelPendingStories() });
        const scheduled = await scheduleDailyDealStories({
            scheduledBy: session.user?.email ?? "admin",
            startNow: true,
        });
        return NextResponse.json({ success: true, scheduled });
    } catch (error) {
        return instagramErrorResponse(error, "Error programando las historias");
    }
}
