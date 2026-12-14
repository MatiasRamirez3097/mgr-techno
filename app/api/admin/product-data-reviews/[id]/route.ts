import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { resolveProductDataReview } from "@/services/productDataReview/resolveProductDataReview";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";

/** Aplica (eligiendo por campo conservar o usar lo nuevo) o descarta una revisión de datos. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        const { id } = await params;
        await resolveProductDataReview(id, await req.json(), actor);
        return NextResponse.json({ success: true });
    } catch (error) {
        if (error instanceof ZodError) {
            return NextResponse.json({ error: error.issues[0]?.message || "Valores inválidos" }, { status: 400 });
        }
        return handlePendingSaleError(error, "Error guardando la revisión");
    }
}
