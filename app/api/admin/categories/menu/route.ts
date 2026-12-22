import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { ZodError } from "zod";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { isBusinessError } from "@/lib/errors/BusinessError";
import { updateCategoryMenu } from "@/services/categories/updateCategoryMenu";

export async function PUT(req: Request) {
    const session = await getServerSession(authOptions);
    if ((session as { role?: string } | null)?.role !== "administrator") {
        return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    try {
        await updateCategoryMenu(await req.json());
        return NextResponse.json({ ok: true });
    } catch (error) {
        if (error instanceof ZodError) {
            return NextResponse.json(
                { error: error.issues[0]?.message || "Datos inválidos" },
                { status: 400 },
            );
        }
        if (isBusinessError(error)) {
            return NextResponse.json({ error: error.message }, { status: error.status });
        }
        console.error("Error guardando el menú de categorías:", error);
        return NextResponse.json({ error: "Error guardando el menú" }, { status: 500 });
    }
}
