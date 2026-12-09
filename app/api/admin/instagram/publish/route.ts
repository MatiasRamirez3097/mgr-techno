import { NextResponse } from "next/server";
import { publishInstagramPost } from "@/services/instagram/publishInstagramPost";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

// Generar las imágenes y esperar a que Instagram las procese puede llevar varios segundos
export const maxDuration = 120;

export async function POST(req: Request) {
    const session = await getAdminSession();
    if (!session) return unauthorized();
    try {
        const post = await publishInstagramPost(await req.json(), { publishedBy: session.user?.email ?? "admin" });
        return NextResponse.json({ success: true, post });
    } catch (error) {
        return instagramErrorResponse(error, "Error publicando en Instagram");
    }
}
