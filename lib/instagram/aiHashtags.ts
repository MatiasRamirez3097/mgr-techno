/**
 * Hashtags sugeridos con IA para los posts e historias de Instagram. Lógica pura (sin base ni
 * llamadas): el pedido al modelo, el formato de la respuesta y la clave del caché.
 */
import { z } from "zod";
import { dedupeHashtags, normalizeHashtag } from "./caption";

export const AI_HASHTAG_MODEL = "claude-opus-5-5";

// Las sugerencias de un mismo producto (o conjunto de productos) se reusan durante este tiempo
export const AI_HASHTAG_CACHE_DAYS = 30;

export const aiHashtagSchema = z.object({
    hashtags: z.array(z.string()).describe("Hashtags sugeridos, de más a menos relevante, con #"),
});

export interface AiHashtagProduct {
    name: string;
    brand: string | null;
    categories: string[];
}

export const AI_HASHTAG_SYSTEM = `Elegís hashtags de Instagram para MGR Techno, una tienda de hardware de PC de Rosario, Argentina, que vende en todo el país. El objetivo es que el post o la historia lo encuentre gente que está por comprar o armar una PC en Argentina.

Criterios:
- Específicos antes que genéricos: el producto o la línea (#rtx4060, #ryzen7), la marca si es conocida (#corsair, #asus) y el tipo de producto en español (#gabinetegamer, #placadevideo, #fuentedepoder).
- Que la gente los use de verdad al buscar: términos de la comunidad gamer y de armado de PC en Argentina (#pcgamerargentina, #armadodepc, #hardwareargentina). Mezclá alguno de mucho uso con otros de nicho.
- Nada de hashtags genéricos sin relación con el producto (#love, #instagood, #follow), ni el nombre de la tienda, ni precios, ni palabras de oferta.
- Una sola palabra por hashtag, sin espacios ni signos (sólo letras, números y _), en minúsculas.`;

/** Pedido al modelo: productos del post y cuántos hashtags hacen falta, sin repetir los fijos */
export function buildHashtagPrompt(products: AiHashtagProduct[], count: number, exclude: string[]): string {
    const lines = products.map((p) => {
        const parts = [p.name];
        if (p.brand) parts.push(`marca ${p.brand}`);
        if (p.categories.length > 0) parts.push(`categoría ${p.categories.join(" > ")}`);
        return `- ${parts.join(" · ")}`;
    });
    const what =
        products.length === 1
            ? "Este es el producto del post:"
            : `Este post muestra ${products.length} productos (ofertas del día); elegí hashtags que cubran el conjunto, priorizando lo que tienen en común:`;
    const skip = exclude.length > 0 ? `\n\nEstos ya van siempre, no los repitas: ${exclude.join(" ")}` : "";
    return `${what}\n${lines.join("\n")}${skip}\n\nDevolvé exactamente ${count} hashtags.`;
}

/** Normaliza la respuesta del modelo: con #, sin repetidos ni los excluidos, como mucho `count` */
export function cleanAiHashtags(raw: string[], count: number, exclude: string[]): string[] {
    const excluded = new Set(dedupeHashtags(exclude.map(normalizeHashtag)).map((t) => t.toLowerCase()));
    return dedupeHashtags(raw.map(normalizeHashtag))
        .filter((t) => !excluded.has(t.toLowerCase()))
        .slice(0, count);
}

/** Clave del caché: los productos (sin importar el orden) y cuántos hashtags se pidieron */
export function aiHashtagCacheKey(productIds: string[], count: number, exclude: string[]): string {
    const ids = [...new Set(productIds)].sort().join(",");
    const fixed = dedupeHashtags(exclude.map(normalizeHashtag))
        .map((t) => t.toLowerCase())
        .sort()
        .join(" ");
    return `${ids}|${count}|${fixed}`;
}
