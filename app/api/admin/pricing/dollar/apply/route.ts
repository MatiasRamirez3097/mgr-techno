import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { applyDollarAdjustment } from "@/services/pricing/dollar/applyDollarAdjustment";

export const maxDuration = 120;

export async function POST(req: Request) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        return NextResponse.json({ success: true, ...(await applyDollarAdjustment(await req.json(), actor)) });
    } catch (error) {
        return handlePendingSaleError(error, "Error aplicando el ajuste");
    }
}
