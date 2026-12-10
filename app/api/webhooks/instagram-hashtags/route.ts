import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { BusinessError } from "@/lib/errors/BusinessError";
import { getDailyHashtagContext, saveDailyHashtags } from "@/services/instagram/dailyHashtags";

// Hashtags del día para la oferta del día: los carga una tarea programada (Claude) que revisa la
// oferta cada mañana. Está bajo /api/webhooks para quedar fuera del matcher de proxy.ts y de la
// regla del firewall de Vercel; se autentica con `Authorization: Bearer <INSTAGRAM_HASHTAGS_TOKEN>`.

function isAuthorized(req: NextRequest): boolean {
    const token = process.env.INSTAGRAM_HASHTAGS_TOKEN;
    if (!token) return false;
    const expected = Buffer.from(`Bearer ${token}`);
    const received = Buffer.from(req.headers.get("authorization") || "");
    return expected.length === received.length && timingSafeEqual(expected, received);
}

const unauthorized = () => NextResponse.json({ error: "No autorizado" }, { status: 401 });

// Productos de la oferta de hoy y los hashtags que la tienda usaría hoy para cada uno
export async function GET(req: NextRequest) {
    if (!isAuthorized(req)) return unauthorized();
    try {
        return NextResponse.json(await getDailyHashtagContext());
    } catch (error) {
        console.error("[instagram-hashtags] GET", error);
        return NextResponse.json({ error: "Error leyendo la oferta del día" }, { status: 500 });
    }
}

// Guarda los hashtags del día: { products: [{ productId, hashtags }], carousel?: [...] }
export async function PUT(req: NextRequest) {
    if (!isAuthorized(req)) return unauthorized();
    try {
        return NextResponse.json({ success: true, ...(await saveDailyHashtags(await req.json())) });
    } catch (error) {
        if (error instanceof ZodError) {
            return NextResponse.json({ error: error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
        }
        if (error instanceof BusinessError) {
            return NextResponse.json({ error: error.message }, { status: error.status });
        }
        if (error instanceof SyntaxError) {
            return NextResponse.json({ error: "El cuerpo debe ser JSON" }, { status: 400 });
        }
        console.error("[instagram-hashtags] PUT", error);
        return NextResponse.json({ error: "Error guardando los hashtags" }, { status: 500 });
    }
}
