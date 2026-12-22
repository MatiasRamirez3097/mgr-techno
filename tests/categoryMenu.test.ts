import { describe, expect, it } from "vitest";
import { categoryMenuSchema } from "@/lib/validators/categoryMenuSchema";
import { getNavShortcuts } from "@/services/categories/helpers";
import type { CategoryDTO } from "@/types/shared/category";

const cat = (name: string, menuOrder: number, extra: Partial<CategoryDTO> = {}): CategoryDTO => ({
    id: name, name, slug: name, image: "", parentId: null, menuOrder, ...extra,
});
const names = (list: CategoryDTO[]) => list.map((c) => c.name);
const id = (n: number) => n.toString(16).padStart(24, "0");

describe("getNavShortcuts", () => {
    const roots = ["f", "e", "d", "c", "b", "a"].map((n, i) => cat(n, 6 - i));

    it("sin ninguna elegida usa las primeras 4 según el orden", () => {
        expect(names(getNavShortcuts(roots))).toEqual(["a", "b", "c", "d"]);
    });

    it("usa sólo las elegidas, en el orden del menú", () => {
        const list = roots.map((c) => ({ ...c, showInNav: ["f", "b"].includes(c.name) }));
        expect(names(getNavShortcuts(list))).toEqual(["b", "f"]);
    });

    it("ignora subcategorías y las que van en Promos", () => {
        const list = [
            ...roots,
            cat("hija", 1, { parentId: "a", showInNav: true }),
            cat("combos", 1, { showInNav: true }),
            cat("z", 9, { showInNav: true }),
        ];
        expect(names(getNavShortcuts(list))).toEqual(["z"]);
    });
});

describe("categoryMenuSchema", () => {
    const order = [1, 2, 3, 4, 5].map(id);
    const ok = (data: unknown) => categoryMenuSchema.safeParse(data).success;

    it("acepta un orden con hasta 4 accesos, o ninguno", () => {
        expect(ok({ order, navIds: order.slice(0, 4) })).toBe(true);
        expect(ok({ order, navIds: [] })).toBe(true);
    });

    it("rechaza más de 4, repetidas, fuera de la lista e ids inválidos", () => {
        expect(ok({ order, navIds: order })).toBe(false);
        expect(ok({ order: [id(1), id(1)], navIds: [] })).toBe(false);
        expect(ok({ order, navIds: [id(9)] })).toBe(false);
        expect(ok({ order: ["x"], navIds: [] })).toBe(false);
    });
});
