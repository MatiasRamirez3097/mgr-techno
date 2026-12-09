import { NextResponse } from "next/server";
import { isBusinessError } from "@/lib/errors/BusinessError";
import { getAndreaniBranches } from "@/services/shipping/andreani/getAndreaniBranches";

/** Sucursales de Andreani para elegir dónde retirar (checkout). */
export async function GET(req: Request) {
    const postcode = new URL(req.url).searchParams.get("postcode") || "";
    try {
        const branches = await getAndreaniBranches(postcode);
        return NextResponse.json({ branches });
    } catch (error) {
        if (isBusinessError(error)) return NextResponse.json({ error: error.message }, { status: error.status });
        console.error("Error consultando sucursales de Andreani:", error);
        return NextResponse.json({ error: "No se pudieron consultar las sucursales" }, { status: 500 });
    }
}
