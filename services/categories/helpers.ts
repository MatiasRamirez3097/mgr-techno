import type { CategoryDTO } from "@/types/shared/category";
import { NAV_SHORTCUTS_LIMIT, OFERTAS_SLUGS } from "@/constants/categories";

export function getRootCategories(categories: CategoryDTO[]) {
    return categories
        .filter(
            (c) =>
                c.parentId == null &&
                c.slug !== "uncategorized" &&
                c.slug !== "sin-categoria" &&
                !OFERTAS_SLUGS.includes(c.slug),
        )
        .sort((a, b) => (a.menuOrder ?? 999) - (b.menuOrder ?? 999));
}

/** Accesos directos de la barra: las raíz elegidas en el admin o, si no hay ninguna, las primeras. */
export function getNavShortcuts(categories: CategoryDTO[]) {
    const roots = getRootCategories(categories);
    const chosen = roots.filter((c) => c.showInNav);
    return (chosen.length > 0 ? chosen : roots).slice(0, NAV_SHORTCUTS_LIMIT);
}

export function getOfertaCategories(categories: CategoryDTO[]) {
    return categories
        .filter((c) => OFERTAS_SLUGS.includes(c.slug))
        .sort((a, b) => (a.menuOrder ?? 999) - (b.menuOrder ?? 999));
}

export function getChildren(categories: CategoryDTO[], parentId: string) {
    return categories
        .filter((c) => c.parentId === parentId)
        .sort((a, b) => (a.menuOrder ?? 999) - (b.menuOrder ?? 999));
}
