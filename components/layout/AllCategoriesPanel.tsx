"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CategoryDTO } from "@/types/shared/category";
import { getChildren } from "@/services/categories/helpers";
import { CategoryGroups } from "./CategoryGroups";

// Espera antes de cambiar de categoría, para poder cruzar en diagonal hacia las subcategorías
const HOVER_DELAY_MS = 90;

/** Panel "Categorías": las raíz a la izquierda y las subcategorías de la elegida a la derecha. */
export function AllCategoriesPanel({
    roots,
    categories,
}: {
    roots: CategoryDTO[];
    categories: CategoryDTO[];
}) {
    const [activeId, setActiveId] = useState(roots[0]?.id);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);

    const active = roots.find((c) => c.id === activeId) ?? roots[0];
    if (!active) return null;

    return (
        <div
            id="nav-all-categories"
            className="absolute top-full left-4 right-4 bg-gray-900 border border-gray-700 rounded-2xl shadow-2xl z-50 flex overflow-hidden max-h-[calc(100vh-8rem)]"
            onMouseLeave={() => clearTimeout(timer.current)}
        >
            <ul className="w-60 shrink-0 bg-gray-950/60 border-r border-gray-800 py-2 overflow-y-auto">
                {roots.map((cat) => (
                    <li key={cat.id}>
                        <Link
                            href={`/productos/categoria/${cat.slug}`}
                            onMouseEnter={() => {
                                clearTimeout(timer.current);
                                timer.current = setTimeout(
                                    () => setActiveId(cat.id),
                                    HOVER_DELAY_MS,
                                );
                            }}
                            onFocus={() => setActiveId(cat.id)}
                            className={`flex items-center justify-between gap-2 px-4 py-2 text-sm transition-colors ${
                                cat.id === active.id
                                    ? "bg-gray-800 text-white"
                                    : "text-gray-300 hover:text-white"
                            }`}
                        >
                            {cat.name}
                            {getChildren(categories, cat.id).length > 0 && (
                                <span aria-hidden className="text-gray-500">
                                    ›
                                </span>
                            )}
                        </Link>
                    </li>
                ))}
            </ul>

            <div
                className="flex-1 p-6 overflow-y-auto min-h-64"
                onMouseEnter={() => clearTimeout(timer.current)}
            >
                <Link
                    href={`/productos/categoria/${active.slug}`}
                    className="inline-block text-sm text-brand font-medium hover:text-white mb-5"
                >
                    Ver todo en {active.name} →
                </Link>
                <CategoryGroups
                    category={active}
                    categories={categories}
                    className="grid grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6"
                />
            </div>
        </div>
    );
}
