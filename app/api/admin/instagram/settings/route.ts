import { NextResponse } from "next/server";
import { updateInstagramSettings } from "@/services/instagram/updateInstagramSettings";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

export async function PUT(req: Request) {
    if (!(await getAdminSession())) return unauthorized();
    try {
        return NextResponse.json({ success: true, settings: await updateInstagramSettings(await req.json()) });
    } catch (error) {
        return instagramErrorResponse(error, "Error guardando la configuración de Instagram");
    }
}
