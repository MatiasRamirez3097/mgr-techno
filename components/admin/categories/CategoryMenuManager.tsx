"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CategoryDTO } from "@/types/shared/category";
import { NAV_SHORTCUTS_LIMIT } from "@/constants/categories";
import {
    getChildren,
    getNavShortcuts,
    getRootCategories,
} from "@/services/categories/helpers";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";

const iconButtonClass =
    "w-10 h-10 shrink-0 flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed";

/** Ids en el orden del menú: cada categoría seguida de sus subcategorías. */
function flattenIds(level: CategoryDTO[], all: CategoryDTO[]): string[] {
    return level.flatMap((c) => [c.id, ...flattenIds(getChildren(all, c.id), all)]);
}

export function CategoryMenuManager({ categories: initial }: { categories: CategoryDTO[] }) {
    const router = useRouter();
    const [categories, setCategories] = useState(initial);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const roots = getRootCategories(categories);
    const chosen = roots.filter((c) => c.showInNav);

    function change(next: CategoryDTO[]) {
        setCategories(next);
        setDirty(true);
        setMessage(null);
    }

    function move(siblings: CategoryDTO[], index: number, step: -1 | 1) {
        const reordered = [...siblings];
        [reordered[index], reordered[index + step]] = [reordered[index + step], reordered[index]];
        const position = new Map(reordered.map((c, i) => [c.id, i + 1]));
        change(categories.map((c) => ({ ...c, menuOrder: position.get(c.id) ?? c.menuOrder })));
    }

    function toggleNav(id: string) {
        change(categories.map((c) => (c.id === id ? { ...c, showInNav: !c.showInNav } : c)));
    }

    function toggleExpanded(id: string) {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (!next.delete(id)) next.add(id);
            return next;
        });
    }

    async function save() {
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/categories/menu", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    order: flattenIds(roots, categories),
                    navIds: chosen.map((c) => c.id),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No se pudo guardar");
            setDirty(false);
            setMessage({ ok: true, text: "Menú guardado" });
            router.refresh();
        } catch (err) {
            setMessage({
                ok: false,
                text: err instanceof Error ? err.message : "No se pudo guardar",
            });
        } finally {
            setSaving(false);
        }
    }

    function renderLevel(siblings: CategoryDTO[], level: number) {
        return (
            <ul className={level > 0 ? "ml-5 border-l border-gray-800" : "divide-y divide-gray-800"}>
                {siblings.map((cat, i) => {
                    const children = getChildren(categories, cat.id);
                    const isOpen = expanded.has(cat.id);
                    return (
                        <li key={cat.id}>
                            <div className="flex items-center gap-1 px-2 py-1">
                                <button
                                    type="button"
                                    onClick={() => move(siblings, i, -1)}
                                    disabled={i === 0 || saving}
                                    aria-label={`Subir ${cat.name}`}
                                    className={iconButtonClass}
                                >
                                    ↑
                                </button>
                                <button
                                    type="button"
                                    onClick={() => move(siblings, i, 1)}
                                    disabled={i === siblings.length - 1 || saving}
                                    aria-label={`Bajar ${cat.name}`}
                                    className={iconButtonClass}
                                >
                                    ↓
                                </button>
                                <span
                                    className={`flex-1 min-w-0 truncate px-2 text-sm ${level === 0 ? "text-white font-medium" : "text-gray-300"}`}
                                >
                                    {cat.name}
                                </span>
                                {level === 0 && (
                                    <label className="flex items-center gap-2 min-h-10 px-2 text-xs text-gray-300 shrink-0 cursor-pointer has-disabled:opacity-40 has-disabled:cursor-not-allowed">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(cat.showInNav)}
                                            onChange={() => toggleNav(cat.id)}
                                            disabled={
                                                saving ||
                                                (!cat.showInNav && chosen.length >= NAV_SHORTCUTS_LIMIT)
                                            }
                                            aria-label={`Mostrar ${cat.name} en la barra`}
                                            className="accent-brand w-4 h-4"
                                        />
                                        En la barra
                                    </label>
                                )}
                                {children.length > 0 ? (
                                    <button
                                        type="button"
                                        onClick={() => toggleExpanded(cat.id)}
                                        aria-expanded={isOpen}
                                        aria-label={`Subcategorías de ${cat.name}`}
                                        className={iconButtonClass}
                                    >
                                        {isOpen ? "▴" : "▾"}
                                    </button>
                                ) : (
                                    <span className="w-10 shrink-0" />
                                )}
                            </div>
                            {isOpen && children.length > 0 && renderLevel(children, level + 1)}
                        </li>
                    );
                })}
            </ul>
        );
    }

    return (
        <div className="max-w-3xl space-y-4">
            <div className={`${cardClass} p-4 space-y-3`}>
                <p className="text-sm text-gray-400">
                    Ordená las categorías y elegí hasta {NAV_SHORTCUTS_LIMIT} para que tengan acceso
                    directo en la barra. Todas aparecen siempre en el panel “Categorías”. En pantallas
                    chicas se ven sólo las dos primeras.
                </p>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-gray-500">En la barra:</span>
                    {getNavShortcuts(categories).map((c) => (
                        <span key={c.id} className="px-2.5 py-1 rounded-lg bg-gray-800 text-gray-200">
                            {c.name}
                        </span>
                    ))}
                </div>
                {chosen.length === 0 && (
                    <p className="text-xs text-gray-500">
                        No elegiste ninguna: se muestran las {NAV_SHORTCUTS_LIMIT} primeras.
                    </p>
                )}
            </div>

            <div className={`${cardClass} overflow-hidden`}>{renderLevel(roots, 0)}</div>

            <div className="sticky bottom-0 py-3 bg-gray-950 flex items-center gap-3">
                <button
                    type="button"
                    onClick={save}
                    disabled={!dirty || saving}
                    className={buttonClass.primary}
                >
                    {saving ? "Guardando..." : "Guardar menú"}
                </button>
                <span role="status" className={`text-sm ${message?.ok === false ? "text-red-400" : "text-green-400"}`}>
                    {message?.text}
                </span>
                {dirty && !saving && !message && (
                    <span className="text-sm text-gray-500">Hay cambios sin guardar</span>
                )}
            </div>
        </div>
    );
}
