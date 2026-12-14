import { NextResponse } from "next/server";
import { handlePendingSaleError } from "@/app/api/admin/pending-sales/adminSession";
import { getPublicRmaStatus } from "@/services/rma/storeRma";

/** Consulta pública del estado (número de RMA + documento). POST para no dejar el documento en la URL. */
export async function POST(req: Request) {
    try {
        const body = await req.json().catch(() => ({}));
        return NextResponse.json({ data: await getPublicRmaStatus(body) });
    } catch (error) {
        return handlePendingSaleError(error, "No pudimos consultar el estado");
    }
}
