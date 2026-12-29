import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { correctPurchaseExchangeRate } from "@/services/purchases/correctPurchaseExchangeRate";

/** Corrige la cotización de una compra en USD ya recibida. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    if (!(await getAdminActor())) return unauthorized();
    try {
        const { id } = await params;
        return NextResponse.json({ data: await correctPurchaseExchangeRate(id, await req.json().catch(() => ({}))) });
    } catch (error) {
        return handlePendingSaleError(error, "Error corrigiendo la cotización");
    }
}
