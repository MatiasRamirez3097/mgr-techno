import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { sendRmaToSupplier } from "@/services/rma/supplierRma";

/** Manda la unidad del caso al proveedor. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        const { id } = await params;
        return NextResponse.json({ data: await sendRmaToSupplier(id, await req.json().catch(() => ({})), actor) });
    } catch (error) {
        return handlePendingSaleError(error, "Error registrando el envío al proveedor");
    }
}
