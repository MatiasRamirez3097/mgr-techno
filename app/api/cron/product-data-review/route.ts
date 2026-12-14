import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { getProductsToReview } from "@/services/productDataReview/getProductsToReview";
import { submitProductDataReviews } from "@/services/productDataReview/submitProductDataReviews";

// Lo usa la tarea programada en la nube de Claude ("Revisión de datos MGR Techno"): GET da los próximos productos a
// investigar y POST recibe lo encontrado. Está bajo /api/cron para quedar fuera del matcher de
// proxy.ts; se autentica con `Authorization: Bearer <PRODUCT_DATA_REVIEW_TOKEN>`.
export const maxDuration = 60;

function isAuthorized(req: NextRequest): boolean {
    const token = process.env.PRODUCT_DATA_REVIEW_TOKEN;
    if (!token) return false;
    const expected = Buffer.from(`Bearer ${token}`);
    const received = Buffer.from(req.headers.get("authorization") || "");
    return expected.length === received.length && timingSafeEqual(expected, received);
}

const unauthorized = () => NextResponse.json({ error: "No autorizado" }, { status: 401 });

export async function GET(req: NextRequest) {
    if (!isAuthorized(req)) return unauthorized();
    const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get("limit")) || 10, 1), 50);
    return NextResponse.json({ products: await getProductsToReview(limit) });
}

export async function POST(req: NextRequest) {
    if (!isAuthorized(req)) return unauthorized();
    try {
        const results = await submitProductDataReviews(await req.json());
        return NextResponse.json({ results });
    } catch (error) {
        if (error instanceof ZodError) {
            const issue = error.issues[0];
            return NextResponse.json(
                { error: `${issue?.path.join(".") || "cuerpo"}: ${issue?.message || "valores inválidos"}` },
                { status: 400 },
            );
        }
        if (error instanceof SyntaxError) {
            return NextResponse.json({ error: "El cuerpo debe ser JSON" }, { status: 400 });
        }
        console.error("Error guardando la revisión de datos de productos:", error);
        return NextResponse.json({ error: "Error guardando la revisión" }, { status: 500 });
    }
}
