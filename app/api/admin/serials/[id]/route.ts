import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { editSerial } from "@/services/serials/updateSerial";

/** Corrige un serial mal cargado. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        const { id } = await params;
        await editSerial(id, await req.json(), actor);
        return NextResponse.json({ success: true });
    } catch (error) {
        return handlePendingSaleError(error, "Error corrigiendo el serial");
    }
}
