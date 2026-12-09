import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { connectDB } from "@/lib/mongodb";
import { OrderModel } from "@/models/Order";
import { isBusinessError } from "@/lib/errors/BusinessError";
import { fetchAndreaniLabel } from "@/lib/shipping/andreani/client";
import { createAndreaniLabel } from "@/services/shipping/andreani/createAndreaniLabel";

// La API de Andreani a veces tarda; el alta no debe cortarse a mitad de camino
export const maxDuration = 60;

type Params = { params: Promise<{ id: string }> };

async function isAdmin() {
    const session = await getServerSession(authOptions);
    return Boolean(session && (session as { role?: string }).role === "administrator");
}

/** Genera la etiqueta (alta del envío en Andreani) con el bulto confirmado por el admin. */
export async function POST(req: Request, { params }: Params) {
    if (!(await isAdmin())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const { id } = await params;
    try {
        const result = await createAndreaniLabel(id, await req.json());
        return NextResponse.json({ success: true, ...result });
    } catch (error) {
        if (error instanceof ZodError) {
            return NextResponse.json({ error: error.issues[0]?.message || "Datos inválidos" }, { status: 400 });
        }
        if (isBusinessError(error)) return NextResponse.json({ error: error.message }, { status: error.status });
        console.error("Error generando la etiqueta de Andreani:", error);
        return NextResponse.json({ error: "Error generando la etiqueta" }, { status: 500 });
    }
}

/** PDF de la etiqueta, pedido a Andreani en el momento (no se guarda una copia). */
export async function GET(_req: Request, { params }: Params) {
    if (!(await isAdmin())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const { id } = await params;
    try {
        await connectDB();
        const order = await OrderModel.findById(id, { shippingLabel: 1 }).lean<{
            shippingLabel?: { shipmentNumber: string; labelUrl: string };
        }>();
        if (!order?.shippingLabel?.labelUrl) {
            return NextResponse.json({ error: "La orden no tiene etiqueta de Andreani" }, { status: 404 });
        }

        const pdf = await fetchAndreaniLabel(order.shippingLabel.labelUrl);
        if (!pdf) {
            return NextResponse.json(
                { error: "Andreani todavía está generando la etiqueta. Probá de nuevo en unos segundos." },
                { status: 409 },
            );
        }

        const filename = `etiqueta-andreani-${order.shippingLabel.shipmentNumber}.pdf`.replace(/[^\w.-]/g, "");
        return new Response(pdf, {
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": `inline; filename="${filename}"`,
                "Cache-Control": "private, no-store",
            },
        });
    } catch (error) {
        if (isBusinessError(error)) return NextResponse.json({ error: error.message }, { status: error.status });
        console.error("Error descargando la etiqueta de Andreani:", error);
        return NextResponse.json({ error: "Error descargando la etiqueta" }, { status: 500 });
    }
}
