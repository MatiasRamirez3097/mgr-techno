import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { registerSerialsOnLots } from "@/services/serials/updateSerial";

/** Carga seriales a unidades en stock que no lo tenían. */
export async function POST(req: Request) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        await registerSerialsOnLots(await req.json(), actor);
        return NextResponse.json({ success: true });
    } catch (error) {
        return handlePendingSaleError(error, "Error cargando los seriales");
    }
}
