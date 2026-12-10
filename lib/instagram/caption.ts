/**
 * Descripción de las publicaciones de Instagram: plantillas con marcadores y hashtags. Funciones
 * puras (sin base de datos), compartidas por el servidor y la vista previa del admin.
 */

// Límites de Instagram para la descripción de un post
export const MAX_CAPTION_LENGTH = 2200;
// Instagram admite hasta 30, pero la tienda usa 5: con más, rinden menos y parecen spam
export const MAX_HASHTAGS = 5;

export const DEFAULT_PRODUCT_CAPTION_TEMPLATE = [
    "{nombre}",
    "",
    "💲 {precio}{precio_anterior}",
    "",
    "👉 Comentá {palabra} y te mandamos el link por DM 📩",
    "",
    "{hashtags}",
].join("\n");

export const DEFAULT_DAILY_DEAL_CAPTION_TEMPLATE = [
    "⚡ OFERTAS DEL DÍA · sólo por hoy",
    "",
    "{productos}",
    "",
    "👉 Comentá {palabra} y te mandamos el link por DM 📩",
    "",
    "{hashtags}",
].join("\n");

export const DEFAULT_KEYWORD = "COMPRAR";

/**
 * Normaliza un hashtag: sin espacios ni signos (salvo "_"), con "#" adelante. Conserva letras con
 * tilde y la ñ, que Instagram acepta. null si no queda nada.
 */
export function normalizeHashtag(raw: string): string | null {
    const body = raw
        .trim()
        .replace(/^#+/, "")
        .replace(/[^\p{L}\p{N}_]/gu, "");
    return body ? `#${body}` : null;
}

/** Hashtags de un texto separado por espacios, comas o saltos de línea */
export function parseHashtags(text: string): string[] {
    return dedupeHashtags(text.split(/[\s,;]+/).map(normalizeHashtag));
}

/** Sin repetidos (sin importar mayúsculas), en el orden en que aparecen */
export function dedupeHashtags(tags: (string | null)[]): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const tag of tags) {
        if (!tag) continue;
        const key = tag.toLocaleLowerCase("es-AR");
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(tag);
    }
    return result;
}

export interface CategoryHashtagNode {
    id: string;
    parentId: string | null;
}

/**
 * Hashtags de un post: primero los de las categorías del producto (cada una con las de sus
 * categorías superiores, de la más específica a la más general) y después los generales; sin
 * repetidos y como mucho MAX_HASHTAGS. Con hashtags del día (los que carga la tarea programada) o
 * de marca, el orden es generales (fijos), del día, marcas y categorías (sólo si falta completar).
 */
export function collectHashtags({
    defaultHashtags,
    categoryHashtags,
    productCategoryIds,
    tree,
    brandHashtags,
    dailyHashtags,
}: {
    brandHashtags?: string[];
    dailyHashtags?: string[];
    defaultHashtags: string[];
    categoryHashtags: Map<string, string[]>;
    productCategoryIds: string[];
    tree: CategoryHashtagNode[];
}): string[] {
    const parents = new Map(tree.map((c) => [c.id, c.parentId]));
    const fromCategories: string[] = [];
    for (const start of productCategoryIds) {
        const visited = new Set<string>();
        let current: string | null = start;
        while (current && !visited.has(current)) {
            visited.add(current);
            fromCategories.push(...(categoryHashtags.get(current) ?? []));
            current = parents.get(current) ?? null;
        }
    }
    const ordered =
        brandHashtags || dailyHashtags
            ? [...defaultHashtags, ...(dailyHashtags ?? []), ...(brandHashtags ?? []), ...fromCategories]
            : [...fromCategories, ...defaultHashtags];
    return dedupeHashtags(ordered.map(normalizeHashtag)).slice(0, MAX_HASHTAGS);
}

export const formatArs = (n: number) => `$${Math.round(n).toLocaleString("es-AR")}`;

/**
 * Reemplaza los marcadores {nombre} de la plantilla. Los marcadores desconocidos quedan como
 * están; las líneas que quedan vacías se colapsan (nunca más de una línea en blanco seguida).
 */
export function renderCaption(template: string, values: Record<string, string>): string {
    const filled = template.replace(/\{([a-z_]+)\}/g, (match, key: string) =>
        key in values ? values[key] : match,
    );
    return filled
        .split("\n")
        .map((line) => line.trimEnd())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

/** Cantidad de hashtags de una descripción */
export function countHashtags(caption: string): number {
    return (caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
}

/** Problema de una descripción para Instagram, o null si se puede publicar */
export function validateCaption(caption: string): string | null {
    if (!caption.trim()) return "La descripción está vacía.";
    if (caption.length > MAX_CAPTION_LENGTH) {
        return `La descripción tiene ${caption.length} caracteres; Instagram permite hasta ${MAX_CAPTION_LENGTH}.`;
    }
    const hashtags = countHashtags(caption);
    if (hashtags > MAX_HASHTAGS) {
        return `La descripción tiene ${hashtags} hashtags; usá como mucho ${MAX_HASHTAGS}.`;
    }
    return null;
}

export interface CaptionProduct {
    name: string;
    brand?: string | null;
    // Precio en efectivo (con la oferta, si tiene)
    price: number;
    // Precio normal, si está en oferta
    regularPrice: number | null;
}

const discountOf = (p: CaptionProduct) =>
    p.regularPrice && p.regularPrice > p.price ? Math.round(((p.regularPrice - p.price) / p.regularPrice) * 100) : 0;

/** Valores de los marcadores para un producto */
export function productCaptionValues(product: CaptionProduct, keyword: string, hashtags: string[]) {
    const discount = discountOf(product);
    return {
        nombre: product.name,
        marca: product.brand ?? "",
        precio: formatArs(product.price),
        precio_anterior: discount > 0 && product.regularPrice ? ` (antes ${formatArs(product.regularPrice)}, -${discount}%)` : "",
        descuento: discount > 0 ? `-${discount}%` : "",
        palabra: keyword,
        hashtags: hashtags.join(" "),
    };
}

/** Valores de los marcadores para el carrusel de las ofertas del día */
export function dailyDealCaptionValues(products: CaptionProduct[], keyword: string, hashtags: string[]) {
    return {
        productos: products
            .map((p) => {
                const discount = discountOf(p);
                return `• ${p.name}: ${formatArs(p.price)}${discount > 0 ? ` (-${discount}%)` : ""}`;
            })
            .join("\n"),
        cantidad: String(products.length),
        palabra: keyword,
        hashtags: hashtags.join(" "),
    };
}

/** Hashtag de cada marca (una vez cada una), en el orden de los productos */
export function brandHashtagsFor(brands: (string | null)[]): string[] {
    return dedupeHashtags(brands.map((b) => (b ? normalizeHashtag(b.toLowerCase()) : null)));
}
