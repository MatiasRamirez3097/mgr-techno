import { NextResponse } from "next/server";
import { handlePendingSaleError } from "@/app/api/admin/pending-sales/adminSession";
import { createStoreRmaRequest } from "@/services/rma/storeRma";

/** Solicitud de garantía desde la tienda (pública). */
export async function POST(req: Request) {
    try {
        const body = await req.json().catch(() => ({}));
        return NextResponse.json(await createStoreRmaRequest(body), { status: 201 });
    } catch (error) {
        return handlePendingSaleError(error, "No pudimos registrar la solicitud");
    }
}
