import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { updateDollarSettings } from "@/services/pricing/dollar/dollarSettings";

export const maxDuration = 120;

export async function PUT(req: Request) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        return NextResponse.json({ success: true, ...(await updateDollarSettings(await req.json())) });
    } catch (error) {
        return handlePendingSaleError(error, "Error guardando la configuración");
    }
}
