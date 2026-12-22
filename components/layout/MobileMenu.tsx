"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import type { CategoryDTO } from "@/types/shared/category";
import { SearchBar } from "./SearchBar";

//CONSTANTS
import { MEGA_MENU_SLUGS, OFERTAS_SLUGS } from "@/constants/categories";

//HELPERS
import {
    getChildren,
    getOfertaCategories,
    getRootCategories,
} from "@/services/categories/helpers";

export function MobileMenu({
    categories,
    showInstallmentPromo = false,
}: {
    categories: CategoryDTO[];
    // Hay productos con la promo de cuotas vigente
    showInstallmentPromo?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
    const pathname = usePathname();
    const { data: session } = useSession();

    // Cerrar al cambiar de ruta
    useEffect(() => {
        setOpen(false);
    }, [pathname]);

    // Bloquear scroll
    useEffect(() => {
        document.body.style.overflow = open ? "hidden" : "";
        return () => {
            document.body.style.overflow = "";
        };
    }, [open]);

    const roots = getRootCategories(categories);
    const ofertasSubs = getOfertaCategories(categories);
    const toggleCategory = (id: string) => {
        setExpandedCats((prev) => {
            const next = new Set(prev);

            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }

            return next;
        });
    };

    function CategoryNode({
        category,
        level = 0,
    }: {
        category: CategoryDTO;
        level?: number;
    }) {
        const subs = getChildren(categories, category.id);

        const hasChildren = subs.length > 0;

        const isExpanded = expandedCats.has(category.id);

        return (
            <div>
                <div className="flex items-center">
                    <Link
                        href={`/productos/categoria/${category.slug}`}
                        className="flex-1 px-3 py-2.5 rounded-xl text-sm text-gray-300 hover:text-white hover:bg-gray-800 transition-colors"
                        style={{
                            paddingLeft: `${12 + level * 16}px`,
                        }}
                    >
                        {category.name}
                    </Link>

                    {hasChildren && (
                        <button
                            onClick={() => toggleCategory(category.id)}
                            className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-white"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className={`w-4 h-4 transition-transform ${
                                    isExpanded ? "rotate-180" : ""
                                }`}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M19 9l-7 7-7-7"
                                />
                            </svg>
                        </button>
                    )}
                </div>

                {hasChildren && isExpanded && (
                    <div className="border-l border-gray-800 ml-4">
                        {subs.map((sub) => (
                            <CategoryNode
                                key={sub.id}
                                category={sub}
                                level={level + 1}
                            />
                        ))}
                    </div>
                )}
            </div>
        );
    }

    return (
        <>
            {/* Botón hamburguesa */}
            <button
                onClick={() => setOpen(true)}
                className="md:hidden w-9 h-9 flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                aria-label="Abrir menú"
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-5 h-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.5}
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                    />
                </svg>
            </button>

            {/* Overlay */}
            <div
                onClick={() => setOpen(false)}
                className={`fixed inset-0 bg-black/60 z-40 transition-opacity duration-300 md:hidden ${
                    open ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
            />

            {/* Drawer */}
            <div
                className={`fixed top-0 left-0 h-full w-[85vw] max-w-sm bg-gray-950 z-50 flex flex-col shadow-2xl transition-transform duration-300 md:hidden ${
                    open ? "translate-x-0" : "-translate-x-full"
                }`}
            >
                {/* Header del drawer */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
                    <Link href="/" className="text-lg font-bold">
                        <span className="text-white">MGR</span>
                        <span className="text-brand">TECHNO</span>
                    </Link>
                    <button
                        onClick={() => setOpen(false)}
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="w-5 h-5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={1.5}
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M6 18L18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                </div>

                {/* Buscador */}
                <div className="px-5 py-4 border-b border-gray-800">
                    <SearchBar />
                </div>

                {/* Categorías */}
                <nav className="flex-1 overflow-y-auto px-3 py-4">
                    <p className="text-xs text-gray-500 font-medium px-2 mb-2 uppercase tracking-wider">
                        Categorías
                    </p>

                    <Link
                        href="/productos"
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-300 hover:text-white hover:bg-gray-800 transition-colors"
                    >
                        Todos los productos
                    </Link>

                    {showInstallmentPromo && (
                        <Link
                            href="/productos/cuotas-sin-interes"
                            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-sky-400 font-medium hover:bg-gray-800"
                        >
                            💳 3 CUOTAS SIN INTERÉS
                        </Link>
                    )}

                    <div className="mb-2">
                        <Link
                            href="/productos/ofertas"
                            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-brand font-medium hover:bg-gray-800"
                        >
                            🔥 OFERTAS
                        </Link>

                        <div className="ml-4 border-l border-gray-800 pl-3">
                            {ofertasSubs.map((sub) => (
                                <Link
                                    key={sub.id}
                                    href={`/productos/categoria/${sub.slug}`}
                                    className="flex items-center px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white hover:bg-gray-800"
                                >
                                    {sub.name}
                                </Link>
                            ))}
                        </div>
                    </div>

                    {roots.map((cat) => (
                        <CategoryNode key={cat.id} category={cat} />
                    ))}
                </nav>

                {/* Footer del drawer — usuario */}
                <div className="border-t border-gray-800 px-5 py-4">
                    {session ? (
                        <div className="flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center text-white text-sm font-bold shrink-0">
                                    {session.user?.name
                                        ?.charAt(0)
                                        .toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm text-white font-medium truncate">
                                        {session.user?.name}
                                    </p>
                                    <p className="text-xs text-gray-400 truncate">
                                        {session.user?.email}
                                    </p>
                                </div>
                            </div>
                            {session?.role === "administrator" && (
                                <Link
                                    href="/admin/dashboard"
                                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-brand/10 border border-brand/30 text-brand text-xs font-semibold hover:bg-brand hover:text-white transition-all shadow-sm"
                                >
                                    <svg
                                        className="w-4 h-4"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                                        />
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                        />
                                    </svg>
                                    Panel de Administración
                                </Link>
                            )}
                            <div className="flex gap-2">
                                <Link
                                    href="/mi-cuenta/ordenes"
                                    className="flex-1 text-center text-sm py-2 rounded-lg bg-gray-800 text-gray-300 hover:text-white transition-colors"
                                >
                                    Mi cuenta
                                </Link>
                                <button
                                    onClick={() =>
                                        signOut({ callbackUrl: "/" })
                                    }
                                    className="flex-1 text-center text-sm py-2 rounded-lg bg-gray-800 text-red-400 hover:text-red-300 transition-colors"
                                >
                                    Salir
                                </button>
                            </div>
                        </div>
                    ) : (
                        <Link
                            href="/login"
                            className="w-full block text-center py-2.5 rounded-xl bg-brand text-white text-sm font-medium hover:brightness-110 transition-all"
                        >
                            Iniciar sesión
                        </Link>
                    )}
                </div>
            </div>
        </>
    );
}
