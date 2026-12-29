"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ResponsiveTable } from "@/components/admin/ui/ResponsiveTable";
import { StickyActionBar } from "@/components/admin/ui/StickyActionBar";
import { buttonClass } from "@/components/admin/ui/styles";
import { DOLLAR_ADJUSTMENT_BATCH } from "@/lib/dollarAdjustment";
import type { DollarAdjustmentRow } from "@/types/shared/dollarAdjustment";

interface Props {
    // En el orden en que se aplican
    rows: DollarAdjustmentRow[];
    rate: number;
}

const PAGE = 100;
const money = (n: number) => `$${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
const percent = (n: number) =>
    `${n > 0 ? "+" : ""}${(n * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;

/** Precios propuestos por la variación del dólar: se elige cuáles aplicar. Las bajas arrancan sin elegir. */
export function DollarAdjustmentTable({ rows, rate }: Props) {
    const router = useRouter();
    const ups = rows.filter((r) => r.change > 0);
    const downs = rows.filter((r) => r.change <= 0);
    const [tab, setTab] = useState<"up" | "down">(ups.length > 0 ? "up" : "down");
    const [selected, setSelected] = useState(() => new Set(ups.map((r) => r.productId)));
    const [limit, setLimit] = useState(PAGE);
    const [progress, setProgress] = useState<string | null>(null);
    const [message, setMessage] = useState<{ ok: boolean; text: string; errors: string[] } | null>(null);

    const visible = tab === "up" ? ups : downs;
    const allSelected = visible.length > 0 && visible.every((r) => selected.has(r.productId));
    const chosen = rows.filter((r) => selected.has(r.productId));

    const toggle = (ids: string[], on: boolean) =>
        setSelected((prev) => {
            const next = new Set(prev);
            for (const id of ids) {
                if (on) next.add(id);
                else next.delete(id);
            }
            return next;
        });

    async function apply() {
        const downCount = chosen.filter((r) => r.change <= 0).length;
        if (
            !confirm(
                `Se van a cambiar los precios de ${chosen.length} producto(s) en la tienda` +
                    `${downCount > 0 ? `, ${downCount} de ellos hacia abajo` : ""}. ¿Continuar?`,
            )
        ) {
            return;
        }
        setMessage(null);
        const ids = chosen.map((r) => r.productId);
        let adjustmentId: string | null = null;
        let updated = 0;
        const errors: string[] = [];
        try {
            for (let i = 0; i < ids.length; i += DOLLAR_ADJUSTMENT_BATCH) {
                setProgress(`Aplicando ${i} de ${ids.length}...`);
                const res: Response = await fetch("/api/admin/pricing/dollar/apply", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ rate, adjustmentId, productIds: ids.slice(i, i + DOLLAR_ADJUSTMENT_BATCH) }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || "Error aplicando el ajuste");
                adjustmentId = data.adjustmentId;
                updated += data.updated;
                errors.push(...data.errors.map((e: { name: string; error: string }) => `${e.name}: ${e.error}`));
            }
            setMessage({ ok: errors.length === 0, text: `${updated} precio(s) actualizados.`, errors });
        } catch (err) {
            const text = err instanceof Error ? err.message : "Error aplicando el ajuste";
            setMessage({ ok: false, text: updated > 0 ? `${text} (ya se habían aplicado ${updated})` : text, errors });
        } finally {
            setProgress(null);
            router.refresh();
        }
    }

    const checkbox = (row: DollarAdjustmentRow) => (
        <input
            type="checkbox"
            aria-label={`Ajustar ${row.name}`}
            checked={selected.has(row.productId)}
            onChange={(e) => toggle([row.productId], e.target.checked)}
            className="h-5 w-5 accent-brand"
        />
    );

    return (
        <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
                {(
                    [
                        ["up", "Suben", ups.length],
                        ["down", "Bajan", downs.length],
                    ] as const
                ).map(([id, label, count]) => (
                    <button
                        type="button"
                        key={id}
                        onClick={() => {
                            setTab(id);
                            setLimit(PAGE);
                        }}
                        aria-pressed={tab === id}
                        className={tab === id ? buttonClass.primary : buttonClass.secondary}
                    >
                        {label} ({count})
                    </button>
                ))}
                {visible.length > 0 && (
                    <button
                        type="button"
                        onClick={() => toggle(visible.map((r) => r.productId), !allSelected)}
                        className={`${buttonClass.ghost} ml-auto`}
                    >
                        {allSelected ? "Quitar todos" : "Elegir todos"}
                    </button>
                )}
            </div>
            {tab === "down" && downs.length > 0 && (
                <p className="mb-3 text-sm text-amber-300">
                    El dólar está más bajo que cuando se pusieron estos precios. Es sólo una propuesta: elegí los que quieras
                    bajar.
                </p>
            )}

            <ResponsiveTable
                rows={visible.slice(0, limit)}
                getRowKey={(r) => r.productId}
                empty={tab === "up" ? "No hay precios para subir." : "No hay precios para bajar."}
                columns={[
                    { key: "select", header: "", mobile: "media", cell: checkbox },
                    {
                        key: "name",
                        header: "Producto",
                        mobile: "title",
                        cell: (r) => (
                            <a href={`/admin/products/${r.productId}`} className="text-white hover:text-brand">
                                {r.name}
                                {r.isBundle && <span className="ml-2 text-xs text-gray-400">Combo</span>}
                                {r.sku && <span className="block text-xs font-normal text-gray-500">{r.sku}</span>}
                            </a>
                        ),
                    },
                    {
                        key: "base",
                        header: "Dólar del precio",
                        align: "right",
                        cell: (r) => (
                            <span className="font-mono text-gray-300">
                                {money(r.baseRate)}
                                <span className="block font-sans text-xs text-gray-500">
                                    {new Date(r.baseAt).toLocaleDateString("es-AR")}
                                </span>
                            </span>
                        ),
                    },
                    {
                        key: "current",
                        header: "Actual",
                        align: "right",
                        cell: (r) => (
                            <span className="font-mono text-gray-300">
                                {money(r.currentPrice)}
                                {r.current.salePrice && (
                                    <span className="block text-xs text-gray-500 line-through">
                                        {money(r.current.regularPrice)}
                                    </span>
                                )}
                            </span>
                        ),
                    },
                    {
                        key: "next",
                        header: "Nuevo",
                        align: "right",
                        cell: (r) => (
                            <span className="font-mono font-semibold text-white">
                                {money(r.nextPrice)}
                                {r.next.salePrice && (
                                    <span className="block text-xs font-normal text-gray-500 line-through">
                                        {money(r.next.regularPrice)}
                                    </span>
                                )}
                            </span>
                        ),
                    },
                    {
                        key: "change",
                        header: "Cambio",
                        align: "right",
                        cell: (r) => (
                            <span className={r.change > 0 ? "text-emerald-300" : "text-red-300"}>
                                {percent(r.change)}
                                <span className="block text-xs text-gray-500">{money(r.nextPrice - r.currentPrice)}</span>
                            </span>
                        ),
                    },
                    {
                        key: "margin",
                        header: "Margen",
                        align: "right",
                        cell: (r) =>
                            r.margin === null ? (
                                <span className="text-gray-500">Sin costo</span>
                            ) : (
                                <span
                                    className={
                                        r.marginStatus === "below_min"
                                            ? "text-red-300"
                                            : r.marginStatus === "below_target"
                                              ? "text-amber-300"
                                              : "text-emerald-300"
                                    }
                                >
                                    {percent(r.margin)}
                                </span>
                            ),
                    },
                ]}
            />
            {visible.length > limit && (
                <button type="button" onClick={() => setLimit((n) => n + PAGE)} className={`${buttonClass.secondary} mt-3`}>
                    Ver más ({visible.length - limit})
                </button>
            )}

            <StickyActionBar
                info={
                    progress ??
                    (message ? (
                        <span className={message.ok ? "text-green-400" : "text-amber-300"}>{message.text}</span>
                    ) : (
                        `${chosen.length} de ${rows.length} elegidos`
                    ))
                }
                top={
                    message && message.errors.length > 0 ? (
                        <ul className="mb-3 max-h-40 overflow-y-auto text-xs text-red-300">
                            {message.errors.map((e) => (
                                <li key={e}>{e}</li>
                            ))}
                        </ul>
                    ) : null
                }
            >
                <button
                    type="button"
                    onClick={apply}
                    disabled={chosen.length === 0 || progress !== null}
                    className={buttonClass.primary}
                >
                    {progress ? "Aplicando..." : `Aplicar a ${chosen.length}`}
                </button>
            </StickyActionBar>
        </div>
    );
}
