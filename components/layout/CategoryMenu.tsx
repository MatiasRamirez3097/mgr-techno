"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { AllCategoriesPanel } from "./AllCategoriesPanel";
import { MegaMenu } from "./MegaMenu";
import type { CategoryDTO } from "@/types/shared/category";

//CONSTANTS
import { MEGA_MENU_SLUGS, NAV_SHORTCUTS_LIMIT } from "@/constants/categories";

//HELPERS
import {
    getChildren,
    getOfertaCategories,
    getRootCategories,
} from "@/services/categories/helpers";

const ALL = "all";
const PROMOS = "promos";

const ITEM_CLASS =
    "flex items-center gap-1 text-sm px-3 py-1 rounded hover:text-white hover:bg-gray-700 transition-colors whitespace-nowrap h-10";
const DROPDOWN_CLASS =
    "absolute top-full left-0 bg-gray-800 border border-gray-700 rounded-lg shadow-xl py-1 min-w-48 z-50";
const DROPDOWN_LINK_CLASS =
    "block px-4 py-2 text-sm text-gray-300 hover:text-white hover:bg-gray-700 transition-colors";

function Caret() {
    return (
        <span aria-hidden className="text-xs text-gray-400">
            ▾
        </span>
    );
}

export function CategoryMenu({
    categories,
    showInstallmentPromo = false,
}: {
    categories: CategoryDTO[];
    // Hay productos con la promo de cuotas vigente
    showInstallmentPromo?: boolean;
}) {
    // "all", "promos" o el id de una categoría con acceso directo
    const [openMenu, setOpenMenu] = useState<string | null>(null);
    const navRef = useRef<HTMLElement>(null);

    // Con pantalla táctil o teclado no hay "mouse leave": se cierra tocando afuera o con Escape
    useEffect(() => {
        if (!openMenu) return;
        const onPointerDown = (e: globalThis.PointerEvent) => {
            if (!navRef.current?.contains(e.target as Node)) setOpenMenu(null);
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpenMenu(null);
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [openMenu]);

    // Excluye "sin-categoria" y las que van dentro de Promos
    const roots = getRootCategories(categories);
    const shortcuts = roots.slice(0, NAV_SHORTCUTS_LIMIT);
    const promoCategories = getOfertaCategories(categories);

    const hoverProps = (menu: string) => ({
        onPointerEnter: (e: PointerEvent) => {
            if (e.pointerType === "mouse") setOpenMenu(menu);
        },
        onPointerLeave: (e: PointerEvent) => {
            if (e.pointerType === "mouse") setOpenMenu(null);
        },
    });

    // Con el mouse ya está abierto por el hover: el click no lo tiene que cerrar
    const buttonProps = (menu: string) => ({
        type: "button" as const,
        "aria-expanded": openMenu === menu,
        onClick: (e: MouseEvent) => {
            const isMouse =
                (e.nativeEvent as globalThis.PointerEvent).pointerType ===
                "mouse";
            setOpenMenu((prev) => (prev === menu && !isMouse ? null : menu));
        },
    });

    return (
        <nav
            ref={navRef}
            aria-label="Categorías y promociones"
            className="relative max-w-6xl mx-auto px-4 flex items-center gap-1 h-10"
            onClick={(e) => {
                // Al elegir un link se cierra el menú
                if ((e.target as HTMLElement).closest("a")) setOpenMenu(null);
            }}
        >
            {/* Todo el catálogo */}
            <div className="static" {...hoverProps(ALL)}>
                <button
                    {...buttonProps(ALL)}
                    aria-controls="nav-all-categories"
                    className={`${ITEM_CLASS} text-white font-medium`}
                >
                    <span aria-hidden>☰</span> Categorías
                    <Caret />
                </button>
                {openMenu === ALL && (
                    <AllCategoriesPanel roots={roots} categories={categories} />
                )}
            </div>

            {/* Promos */}
            <div className="relative" {...hoverProps(PROMOS)}>
                <button
                    {...buttonProps(PROMOS)}
                    className={`${ITEM_CLASS} text-brand font-medium`}
                >
                    🔥 Promos
                    <Caret />
                </button>
                {openMenu === PROMOS && (
                    <div className={DROPDOWN_CLASS}>
                        <Link
                            href="/productos/ofertas"
                            className={DROPDOWN_LINK_CLASS}
                        >
                            Todas las ofertas
                        </Link>
                        {promoCategories.map((cat) => (
                            <Link
                                key={cat.id}
                                href={`/productos/categoria/${cat.slug}`}
                                className={DROPDOWN_LINK_CLASS}
                            >
                                {cat.name}
                            </Link>
                        ))}
                    </div>
                )}
            </div>

            {showInstallmentPromo && (
                <Link
                    href="/productos/cuotas-sin-interes"
                    className={`${ITEM_CLASS} text-sky-400 font-medium`}
                >
                    💳 3 cuotas sin interés
                </Link>
            )}

            <span aria-hidden className="h-5 w-px bg-gray-700 mx-2 shrink-0" />

            {/* Accesos directos: en pantallas medianas entran sólo los dos primeros */}
            {shortcuts.map((cat, index) => {
                const isMegaMenu = MEGA_MENU_SLUGS.includes(cat.slug);
                const subs = getChildren(categories, cat.id);

                return (
                    <div
                        key={cat.id}
                        className={`${isMegaMenu ? "static" : "relative"} ${
                            index >= 2 ? "hidden lg:block" : ""
                        }`}
                        {...(subs.length > 0 ? hoverProps(cat.id) : {})}
                    >
                        <Link
                            href={`/productos/categoria/${cat.slug}`}
                            className={`${ITEM_CLASS} text-gray-300`}
                        >
                            {cat.name}
                            {subs.length > 0 && <Caret />}
                        </Link>

                        {openMenu === cat.id &&
                            (isMegaMenu ? (
                                <MegaMenu
                                    category={cat}
                                    categories={categories}
                                />
                            ) : (
                                <div className={DROPDOWN_CLASS}>
                                    {subs.map((sub) => (
                                        <Link
                                            key={sub.id}
                                            href={`/productos/categoria/${sub.slug}`}
                                            className={DROPDOWN_LINK_CLASS}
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
