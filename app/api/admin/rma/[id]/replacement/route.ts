import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { createRmaReplacement } from "@/services/rma/createRmaReplacement";

/** Genera el pedido sin cargo con el producto de reemplazo. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        const { id } = await params;
        const body = await req.json().catch(() => ({}));
        return NextResponse.json({ data: await createRmaReplacement(id, body, actor) }, { status: 201 });
    } catch (error) {
        return handlePendingSaleError(error, "Error generando el pedido de reemplazo");
    }
}
