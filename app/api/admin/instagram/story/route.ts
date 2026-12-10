import { NextResponse } from "next/server";
import { publishInstagramStory } from "@/services/instagram/publishInstagramStory";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

// Generar la imagen y esperar a que Instagram la procese puede llevar varios segundos
export const maxDuration = 60;

// Publica la historia de un producto ({ productId, kind? })
export async function POST(req: Request) {
    const session = await getAdminSession();
    if (!session) return unauthorized();
    try {
        const post = await publishInstagramStory(await req.json(), { publishedBy: session.user?.email ?? "admin" });
        return NextResponse.json({ success: true, post });
    } catch (error) {
        return instagramErrorResponse(error, "Error publicando la historia en Instagram");
    }
}
