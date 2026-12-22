import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { addRmaNote } from "@/services/rma/updateRmaCase";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        const { id } = await params;
        return NextResponse.json({ data: await addRmaNote(id, await req.json(), actor) });
    } catch (error) {
        return handlePendingSaleError(error, "Error agregando la nota");
    }
}
