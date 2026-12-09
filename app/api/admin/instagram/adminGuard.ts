import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { ZodError } from "zod";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { BusinessError } from "@/lib/errors/BusinessError";
import { InstagramApiError } from "@/lib/instagram/graph";

/** Sesión de administrador, o null (el proxy ya protege /api/admin; esto es la segunda barrera) */
export async function getAdminSession() {
    const session = await getServerSession(authOptions);
    if (!session || (session as { role?: string }).role !== "administrator") return null;
    return session;
}

export const unauthorized = () => NextResponse.json({ error: "No autorizado" }, { status: 401 });

/** Respuesta de error común de las rutas de Instagram */
export function instagramErrorResponse(error: unknown, fallback: string) {
    if (error instanceof ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || "Valores inválidos" }, { status: 400 });
    }
    if (error instanceof BusinessError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof InstagramApiError) {
        return NextResponse.json({ error: `Instagram respondió: ${error.message}` }, { status: 502 });
    }
    console.error(`${fallback}:`, error instanceof Error ? error.message : error);
    return NextResponse.json({ error: fallback }, { status: 500 });
}
