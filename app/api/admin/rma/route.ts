import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { createRmaCase } from "@/services/rma/createRmaCase";

/** Abre un caso de RMA desde el panel. */
export async function POST(req: Request) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        const rma = await createRmaCase(await req.json(), actor, "admin");
        return NextResponse.json({ data: rma }, { status: 201 });
    } catch (error) {
        return handlePendingSaleError(error, "Error abriendo el caso de RMA");
    }
}
