import { BusinessError } from "@/lib/errors/BusinessError";
import { ANDREANI_API_URL } from "@/lib/shipping/andreani/client";
import { parseAndreaniBranches, type AndreaniBranch } from "@/lib/shipping/andreani/branches";

// Las sucursales casi no cambian: un día de caché alcanza y evita pegarle a Andreani en cada checkout
const REVALIDATE_SECONDS = 24 * 60 * 60;

/** Sucursales de Andreani que atienden un código postal (público, sin token). */
export async function getAndreaniBranches(postcode: string): Promise<AndreaniBranch[]> {
    const cp = String(postcode || "").trim();
    if (!/^\d{4}$/.test(cp)) throw new BusinessError("Código postal inválido", 400);

    const res = await fetch(`${ANDREANI_API_URL}/v2/sucursales?codigoPostal=${cp}`, {
        next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) {
        console.error("Andreani sucursales respondió", res.status);
        throw new BusinessError("No se pudieron consultar las sucursales de Andreani", 502);
    }
    return parseAndreaniBranches(await res.json().catch(() => null));
}
