import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { getExpectedStock } from "@/services/stockCounts/getExpectedStock";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";

/** Cuánto debería haber de un producto en el local, antes de contarlo: `?productId=...` */
export async function GET(req: Request) {
    if (!(await getAdminActor())) return unauthorized();
    try {
        const productId = new URL(req.url).searchParams.get("productId") ?? "";
        if (!Types.ObjectId.isValid(productId)) {
            return NextResponse.json({ error: "Producto inválido" }, { status: 400 });
        }
        await connectDB();
        const expected = (await getExpectedStock([productId])).get(productId);
        if (!expected) return NextResponse.json({ error: "Producto no encontrado" }, { status: 404 });
        return NextResponse.json({ success: true, data: expected });
    } catch (error) {
        return handlePendingSaleError(error, "Error calculando el stock esperado");
    }
}
