"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ProductSelector } from "@/components/admin/ProductSelector";
import { StickyActionBar } from "@/components/admin/ui/StickyActionBar";
import { buttonClass, cardClass, compactInputClass } from "@/components/admin/ui/styles";
import { resolveDollarParticipation } from "@/lib/dollarAdjustment";
import type { DollarAdjustmentSettings } from "@/types/shared/dollarAdjustment";

type Choice = "" | "yes" | "no";
const toChoice = (v: boolean | null): Choice => (v === null ? "" : v ? "yes" : "no");
const fromChoice = (v: string) => (v === "" ? null : v === "yes");

/** Qué productos siguen al dólar. Guardar acá no cambia ningún precio. */
export function DollarSettingsForm({ settings }: { settings: DollarAdjustmentSettings }) {
    const router = useRouter();
    const [general, setGeneral] = useState(settings.general);
    const [categories, setCategories] = useState(settings.categories);
    const [products, setProducts] = useState(settings.products);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const nodes = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
    const savedCategories = new Map(settings.categories.map((c) => [c.id, c.dollarAdjust]));

    async function save() {
        setSaving(true);
        setMessage(null);
        try {
            const kept = new Set(products.map((p) => p.id));
            const res = await fetch("/api/admin/pricing/dollar/settings", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    general,
                    categories: categories
                        .filter((c) => c.dollarAdjust !== savedCategories.get(c.id))
                        .map(({ id, dollarAdjust }) => ({ id, dollarAdjust })),
                    products: [
                        ...products.map(({ id, dollarAdjust }) => ({ id, dollarAdjust })),
                        // Los que se quitaron vuelven a seguir a su categoría
                        ...settings.products.filter((p) => !kept.has(p.id)).map((p) => ({ id: p.id, dollarAdjust: null })),
                    ],
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Error guardando la configuración");
            setMessage({ ok: true, text: `Guardado: participan ${data.participants} productos.` });
            router.refresh();
        } catch (err) {
            setMessage({ ok: false, text: err instanceof Error ? err.message : "Error guardando la configuración" });
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="space-y-6">
            <section className={`${cardClass} p-4 sm:p-6`}>
                <label className="flex items-start gap-3">
                    <input
                        type="checkbox"
                        checked={general}
                        onChange={(e) => setGeneral(e.target.checked)}
                        className="mt-0.5 h-5 w-5 accent-brand"
                    />
                    <span>
                        <span className="block text-sm font-semibold text-white">Todos los productos siguen al dólar</span>
                        <span className="text-sm text-gray-400">
                            Salvo las categorías y productos que marques distinto abajo. Guardar no cambia ningún precio:
                            sólo define cuáles aparecen en la propuesta.
                        </span>
                    </span>
                </label>
            </section>

            <section className={`${cardClass} p-4 sm:p-6`}>
                <h2 className="text-base font-bold text-white">Por categoría</h2>
                <p className="mb-3 text-sm text-gray-400">
                    &quot;Heredar&quot; usa lo de la categoría superior o, si no hay, lo general.
                </p>
                <ul className="divide-y divide-gray-800">
                    {categories.map((c) => (
                        <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                            <span className="text-gray-200" style={{ paddingLeft: Math.min(c.depth, 4) * 14 }}>
                                {c.name}
                            </span>
                            <select
                                aria-label={`Ajuste por dólar de ${c.name}`}
                                value={toChoice(c.dollarAdjust)}
                                onChange={(e) => {
                                    const dollarAdjust = fromChoice(e.target.value);
                                    setCategories((prev) => prev.map((x) => (x.id === c.id ? { ...x, dollarAdjust } : x)));
                                }}
                                className={`${compactInputClass} !w-40 shrink-0`}
                            >
                                <option value="">
                                    Heredar (
                                    {resolveDollarParticipation(
                                        { categoryIds: c.parentId ? [c.parentId] : [] },
                                        nodes,
                                        general,
                                    )
                                        ? "sí"
                                        : "no"}
                                    )
                                </option>
                                <option value="yes">Sí</option>
                                <option value="no">No</option>
                            </select>
                        </li>
                    ))}
                </ul>
            </section>

            <section className={`${cardClass} p-4 sm:p-6`}>
                <h2 className="text-base font-bold text-white">Excepciones por producto</h2>
                <p className="mb-3 text-sm text-gray-400">Mandan sobre la categoría y lo general.</p>
                <ProductSelector
                    value={null}
                    statusAll
                    onChange={(p) => {
                        if (!p) return;
                        setProducts((prev) =>
                            prev.some((x) => x.id === p.id) ? prev : [...prev, { id: p.id, name: p.name, dollarAdjust: false }],
                        );
                    }}
                />
                <ul className="mt-3 divide-y divide-gray-800">
                    {products.map((p) => (
                        <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                            <span className="min-w-0 flex-1 text-gray-200">{p.name}</span>
                            <select
                                aria-label={`Ajuste por dólar de ${p.name}`}
                                value={p.dollarAdjust ? "yes" : "no"}
                                onChange={(e) => {
                                    const dollarAdjust = e.target.value === "yes";
                                    setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, dollarAdjust } : x)));
                                }}
                                className={`${compactInputClass} !w-40`}
                            >
                                <option value="yes">Sigue al dólar</option>
                                <option value="no">No lo sigue</option>
                            </select>
                            <button
                                type="button"
                                onClick={() => setProducts((prev) => prev.filter((x) => x.id !== p.id))}
                                className={buttonClass.ghost}
                            >
                                Quitar
                            </button>
                        </li>
                    ))}
                </ul>
            </section>

            <StickyActionBar
                info={message && <span className={message.ok ? "text-green-400" : "text-red-400"}>{message.text}</span>}
            >
                <button type="button" onClick={save} disabled={saving} className={buttonClass.primary}>
                    {saving ? "Guardando..." : "Guardar"}
                </button>
            </StickyActionBar>
        </div>
    );
}
