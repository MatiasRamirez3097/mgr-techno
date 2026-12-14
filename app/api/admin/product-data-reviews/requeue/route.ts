import { NextResponse } from "next/server";
import { requeueProductDataReview } from "@/services/productDataReview/requeueProductDataReview";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";

/** "Revisar de nuevo": vuelve a poner los productos en la cola de la tarea programada. */
export async function POST(req: Request) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        const body = (await req.json().catch(() => ({}))) as { productIds?: unknown };
        const productIds = Array.isArray(body.productIds) ? body.productIds.map(String) : [];
        return NextResponse.json({ success: true, requeued: await requeueProductDataReview(productIds) });
    } catch (error) {
        return handlePendingSaleError(error, "Error volviendo a poner en revisión");
    }
}
