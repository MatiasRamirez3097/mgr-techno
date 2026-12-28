import { beforeEach, describe, expect, it, vi } from "vitest";
import { searchElitProducts } from "@/services/distributors/elit/searchElitProducts";

type ElitParams = Record<string, string | number>;
const { requestElitProducts } = vi.hoisted(() => ({
    requestElitProducts: vi.fn<(params: ElitParams) => Promise<{ items: unknown[]; total: number | null }>>(),
}));
vi.mock("@/services/distributors/elit/requestElitProducts", () => ({ requestElitProducts }));

// Categoría simulada con `size` productos (IDs 1..size), 100 por página
const category = (size: number, total: number | null = size) => async (p: ElitParams) => ({
    items: Array.from({ length: 100 }, (_, i) => ({ id: Number(p.offset) + i })).filter((i) => i.id <= size),
    total,
});

describe("searchElitProducts", () => {
    beforeEach(() => {
        requestElitProducts.mockReset();
    });

    it("trae los productos de todas las páginas, con los filtros en cada una", async () => {
        requestElitProducts.mockImplementation(category(230));
        const products = await searchElitProducts({ categoria: "Memorias" });
        expect(products.map((p) => p.id)).toEqual(Array.from({ length: 230 }, (_, i) => i + 1));
        expect(requestElitProducts.mock.calls.map(([p]) => p.offset)).toEqual([1, 101, 201]);
        expect(requestElitProducts.mock.calls.every(([p]) => p.categoria === "Memorias")).toBe(true);
    });

    it("con una página incompleta hace una sola consulta", async () => {
        requestElitProducts.mockImplementation(category(40));
        expect(await searchElitProducts({ nombre: "3200mhz" })).toHaveLength(40);
        expect(requestElitProducts).toHaveBeenCalledTimes(1);
    });

    it("sin total informado avanza hasta la última página", async () => {
        requestElitProducts.mockImplementation(category(650, null));
        expect(await searchElitProducts({ categoria: "Memorias" })).toHaveLength(650);
    });

    it("si falla una página posterior conserva las demás", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => {});
        requestElitProducts.mockImplementation(async (p) => {
            if (p.offset === 101) throw new Error("timeout");
            return category(230)(p);
        });
        expect(await searchElitProducts({ categoria: "Memorias" })).toHaveLength(130);
        expect(log).toHaveBeenCalledOnce();
        log.mockRestore();
    });

    it("si falla la primera página lanza el error", async () => {
        requestElitProducts.mockRejectedValue(new Error("HTTP 500"));
        await expect(searchElitProducts({ categoria: "Memorias" })).rejects.toThrow("HTTP 500");
    });
});
