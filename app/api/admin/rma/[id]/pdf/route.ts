import { NextResponse } from "next/server";
import { getAdminActor, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { generatePdf } from "@/lib/pdf/generators/generatePdf";
import { rmaReceiptTemplate } from "@/lib/pdf/templates/rmaReceiptTemplate";
import { getRmaCase } from "@/services/rma/updateRmaCase";

/** Comprobante de ingreso del equipo para el cliente. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    if (!(await getAdminActor())) return unauthorized();
    try {
        const { id } = await params;
        const rma = await getRmaCase(id);
        if (!rma) return NextResponse.json({ error: "Caso no encontrado" }, { status: 404 });

        const buffer = await generatePdf(rmaReceiptTemplate(rma));
        return new Response(new Uint8Array(buffer), {
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": `inline; filename="${rma.number}.pdf"`,
            },
        });
    } catch (error) {
        console.error("Error generando el comprobante de RMA:", error);
        return NextResponse.json({ error: "Error generando el comprobante" }, { status: 500 });
    }
}
