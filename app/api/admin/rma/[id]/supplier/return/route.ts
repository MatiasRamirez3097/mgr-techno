import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { registerSupplierReturn } from "@/services/rma/supplierRma";

/** Registra lo que devolvió el proveedor. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const actor = await getAdminActor();
    if (!actor) return unauthorized();
    try {
        const { id } = await params;
        return NextResponse.json({ data: await registerSupplierReturn(id, await req.json(), actor) });
    } catch (error) {
        return handlePendingSaleError(error, "Error registrando la devolución del proveedor");
    }
}
