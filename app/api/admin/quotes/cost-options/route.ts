import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getQuoteCostOptions } from "@/services/quotes/getQuoteCostOptions";

// Costos de productos propios (stock y distribuidores vinculados): ?ids=a,b,c
export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || (session as { role?: string }).role !== "administrator") {
        return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    try {
        const ids = (req.nextUrl.searchParams.get("ids") || "")
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean);
        const options = await getQuoteCostOptions(ids);
        return NextResponse.json({ options });
    } catch (err: unknown) {
        console.error("Error en GET quotes/cost-options:", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Error al obtener costos" },
            { status: 500 },
        );
    }
}
