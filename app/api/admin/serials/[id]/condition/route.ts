import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { setSerialCondition } from "@/services/serials/updateSerial";

/** Marca una unidad en stock como defectuosa o la vuelve a disponible. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        const { id } = await params;
        await setSerialCondition(id, await req.json(), actor);
        return NextResponse.json({ success: true });
    } catch (error) {
        return handlePendingSaleError(error, "Error cambiando el estado del serial");
    }
}
