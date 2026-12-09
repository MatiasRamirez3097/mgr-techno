import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { isBusinessError } from "@/lib/errors/BusinessError";
import {
    markAndreaniLabelManual,
    unmarkAndreaniLabelManual,
} from "@/services/shipping/andreani/markAndreaniLabelManual";

type Params = { params: Promise<{ id: string }> };

async function isAdmin() {
    const session = await getServerSession(authOptions);
    return Boolean(session && (session as { role?: string }).role === "administrator");
}

function errorResponse(error: unknown, fallback: string) {
    if (error instanceof ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || "Datos inválidos" }, { status: 400 });
    }
    if (isBusinessError(error)) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error(`${fallback}:`, error);
    return NextResponse.json({ error: fallback }, { status: 500 });
}

/** Marca la etiqueta como hecha por fuera del sistema (número de envío opcional). */
export async function POST(req: Request, { params }: Params) {
    if (!(await isAdmin())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const { id } = await params;
    try {
        const result = await markAndreaniLabelManual(id, await req.json().catch(() => ({})));
        return NextResponse.json({ success: true, ...result });
    } catch (error) {
        return errorResponse(error, "Error marcando la etiqueta");
    }
}

/** Deshace la marca manual. */
export async function DELETE(_req: Request, { params }: Params) {
    if (!(await isAdmin())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const { id } = await params;
    try {
        await unmarkAndreaniLabelManual(id);
        return NextResponse.json({ success: true });
    } catch (error) {
        return errorResponse(error, "Error desmarcando la etiqueta");
    }
}
