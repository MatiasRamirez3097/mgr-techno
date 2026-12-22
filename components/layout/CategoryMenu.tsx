"use client";

import Link from "next/link";
import { useState } from "react";
import { MegaMenu } from "./MegaMenu";
import type { CategoryDTO } from "@/types/shared/category";
// Categorías que se agrupan bajo "Ofertas"

//CONSTANTS
import { MEGA_MENU_SLUGS, OFERTAS_SLUGS } from "@/constants/categories";

//HELPERS
import {
    getChildren,
    getOfertaCategories,
    getRootCategories,
} from "@/services/categories/helpers";

export function CategoryMenu({
    categories,
    showInstallmentPromo = false,
}: {
    categories: CategoryDTO[];
    // Hay productos con la promo de cuotas vigente
    showInstallmentPromo?: boolean;
}) {
    const [openId, setOpenId] = useState<string | null>(null);
    const [ofertasOpen, setOfertasOpen] = useState(false);

    // Excluimos "sin-categoria" y las que van dentro de Ofertas
    const roots = getRootCategories(categories);

    // Categorías que van dentro del desplegable Ofertas
    const ofertasSubs = getOfertaCategories(categories);

    return (
        <nav className="relative max-w-6xl mx-auto px-4 flex items-center gap-1 h-10">
            {/* Desplegable Ofertas */}
            <div
                className="relative"
                onMouseEnter={() => setOfertasOpen(true)}
                onMouseLeave={() => setOfertasOpen(false)}
            >
                <Link
                    href="/productos/ofertas"
                    className="flex items-center gap-1 text-sm text-brand font-medium hover:text-white px-3 py-1 rounded hover:bg-gray-700 transition-colors shrink-0 h-10"
                >
                    🔥 OFERTAS
                    {ofertasSubs.length > 0 && (
                        <span className="text-xs text-gray-400">▾</span>
                    )}
                </Link>

                {ofertasSubs.length > 0 && ofertasOpen && (
                    <div className="absolute top-full left-0 bg-gray-800 border border-gray-700 rounded-lg shadow-xl py-1 min-w-48 z-50">
                        {ofertasSubs.map((sub) => (
                            <Link
                                key={sub.id}
                                href={`/productos/categoria/${sub.slug}`}
                                className="block px-4 py-2 text-sm text-gray-300 hover:text-white hover:bg-gray-700 transition-colors"
                            >
                                {sub.name}
                            </Link>
                        ))}
                    </div>
                )}
            </div>

            {showInstallmentPromo && (
                <Link
                    href="/productos/cuotas-sin-interes"
                    className="flex items-center gap-1 text-sm text-sky-400 font-medium hover:text-white px-3 py-1 rounded hover:bg-gray-700 transition-colors shrink-0 h-10"
                >
                    💳 3 CUOTAS SIN INTERÉS
                </Link>
            )}

            {/* Resto de categorías raíz */}
            {roots.map((cat) => {
                const isMegaMenu = MEGA_MENU_SLUGS.includes(cat.slug);
                const subs = getChildren(categories, cat.id);
                const hasChildren = subs.length > 0;

                return (
                    <div
                        key={cat.id}
                        className={isMegaMenu ? "static" : "relative"}
                        onMouseEnter={() => hasChildren && setOpenId(cat.id)}
                        onMouseLeave={() => setOpenId(null)}
                    >
                        <Link
                            href={`/productos/categoria/${cat.slug}`}
                            className="flex items-center gap-1 text-sm text-gray-300 hover:text-white px-3 py-1 rounded hover:bg-gray-700 transition-colors shrink-0 h-10"
                        >
                            {cat.name}
                            {hasChildren && (
                                <span className="text-xs text-gray-400">▾</span>
                            )}
                        </Link>

                        {hasChildren &&
                            openId === cat.id &&
                            (isMegaMenu ? (
                                <MegaMenu
                                    category={cat}
                                    categories={categories}
                                />
                            ) : (
                                <div className="absolute top-full left-0 bg-gray-800 border border-gray-700 rounded-lg shadow-xl py-1 min-w-48 z-50">
                                    {subs.map((sub) => (
                                        <Link
                                            key={sub.id}
                                            href={`/productos/categoria/${sub.slug}`}
                                            className="block px-4 py-2 text-sm text-gray-300 hover:text-white hover:bg-gray-700"
                                        >
                                            {sub.name}
                                        </Link>
                                    ))}
                                </div>
                            ))}
                    </div>
                );
            })}
        </nav>
    );
}
