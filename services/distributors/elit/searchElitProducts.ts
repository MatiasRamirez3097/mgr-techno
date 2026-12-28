import { ELIT_PAGE_SIZE, type ElitRawProduct } from "@/lib/distributors/elitMapper";
import { requestElitProducts } from "./requestElitProducts";

const PAGE_CONCURRENCY = 4;
const MAX_PAGES = 60;

/**
 * Todos los productos de Elit (con y sin stock) que cumplen los filtros, recorriendo las páginas.
 * Si falla la primera página lanza el error; si falla una posterior, devuelve las demás.
 */
export async function searchElitProducts(
    filters: Record<string, string | number>,
): Promise<ElitRawProduct[]> {
    const fetchPage = (page: number) =>
        requestElitProducts({ ...filters, limit: ELIT_PAGE_SIZE, offset: 1 + page * ELIT_PAGE_SIZE });

    const first = await fetchPage(0);
    const products = [...first.items];
    if (first.items.length < ELIT_PAGE_SIZE) return products;

    // Sin total informado se avanza hasta encontrar una página incompleta
    const pages = first.total === null ? MAX_PAGES : Math.min(MAX_PAGES, Math.ceil(first.total / ELIT_PAGE_SIZE));

    for (let start = 1; start < pages; start += PAGE_CONCURRENCY) {
        const batch = Array.from({ length: Math.min(PAGE_CONCURRENCY, pages - start) }, (_, i) => start + i);
        const results = await Promise.allSettled(batch.map(fetchPage));

        let isLastPage = false;
        results.forEach((result, i) => {
            if (result.status === "rejected") {
                console.error(`Error en la página ${batch[i] + 1} de Elit:`, result.reason);
                return;
            }
            products.push(...result.value.items);
            if (result.value.items.length < ELIT_PAGE_SIZE) isLastPage = true;
        });
        if (isLastPage) break;
    }

    return products;
}
