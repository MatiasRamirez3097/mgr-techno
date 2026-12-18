"use client";

import {
    MANUAL_COST_SOURCE,
    costSourceLabel,
    formatMargin,
    type QuoteCostOption,
} from "@/lib/quotes/costOptions";
import type { QuoteItemOrigin } from "@/types/shared/quote";

interface Props {
    origin: QuoteItemOrigin;
    distributor?: string;
    costPrice?: number;
    costSource?: string;
    // Costos posibles del producto propio (stock y distribuidores vinculados); undefined = cargando
    options?: QuoteCostOption[];
    margin: number | null;
    // Etiqueta del margen (ej: "Margen" o "Margen s/ref.")
    marginLabel?: string;
    onChange: (cost: { costPrice: number; costSource?: string }) => void;
}

const formatArs = (n: number) => `$${Math.round(n).toLocaleString("es-AR")}`;

const selectClass =
    "bg-gray-900 border border-gray-700 rounded-lg px-2 py-1 text-xs text-white outline-none focus:border-brand max-w-full";
const inputClass =
    "w-28 bg-gray-900 border border-gray-700 rounded-lg px-2 py-1 text-xs text-white font-mono text-right outline-none focus:border-brand";

function optionText(o: QuoteCostOption): string {
    const stock = o.inStock ? (o.stockLabel ? ` (${o.stockLabel})` : "") : " (sin stock)";
    return `${costSourceLabel(o.source)} · ${formatArs(o.cost)}${stock}`;
}

/**
 * Franja de costo y margen de una línea del presupuesto (sólo para el admin, no va al PDF).
 * Ítems de mayorista: el costo del distribuidor elegido. Productos propios: se elige de dónde
 * sale el costo (stock propio o un distribuidor vinculado) o se carga a mano. Manuales: a mano.
 */
export function QuoteLineCost({
    origin,
    distributor,
    costPrice,
    costSource,
    options,
    margin,
    marginLabel = "Margen",
    onChange,
}: Props) {
    const cost = Number(costPrice) || 0;

    const marginBadge =
        margin !== null ? (
            <span className="text-gray-400">
                {marginLabel}:{" "}
                <strong className={`font-mono ${margin >= 0 ? "text-emerald-300" : "text-red-400"}`}>
                    {formatMargin(margin)}
                </strong>
            </span>
        ) : (
            <span className="text-gray-500">Sin costo: no se calcula el margen</span>
        );

    if (origin === "distributor") {
        return (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="text-gray-400">
                    Costo {costSourceLabel(distributor) || "mayorista"}:{" "}
                    <strong className="font-mono text-white">{cost > 0 ? formatArs(cost) : "—"}</strong>
                </span>
                {marginBadge}
            </div>
        );
    }

    const costInput = (
        <input
            type="number"
            min="0"
            step="0.01"
            value={cost || ""}
            placeholder="Costo c/IVA"
            onChange={(e) =>
                onChange({
                    costPrice: Math.max(0, Number(e.target.value) || 0),
                    costSource: origin === "internal" ? MANUAL_COST_SOURCE : undefined,
                })
            }
            className={inputClass}
        />
    );

    if (origin === "manual") {
        return (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <label className="flex items-center gap-2 text-gray-400">
                    Costo unit. ($) {costInput}
                </label>
                {marginBadge}
            </div>
        );
    }

    // Producto propio
    const list = options ?? [];
    // Sin origen y con costo: se cargó a mano antes de que existiera la elección
    const selected = costSource || (cost > 0 ? MANUAL_COST_SOURCE : "");
    const current = list.find((o) => o.source === selected);
    // El origen guardado ya no figura (sin stock propio, vínculo quitado): se conserva el costo guardado
    const missingSaved = selected && selected !== MANUAL_COST_SOURCE && !current;
    const isManual = selected === MANUAL_COST_SOURCE || (!selected && list.length === 0);

    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            <label className="flex flex-wrap items-center gap-2 text-gray-400">
                Costo
                {options === undefined ? (
                    <span className="text-gray-500">cargando…</span>
                ) : (
                    <select
                        value={selected}
                        onChange={(e) => {
                            const value = e.target.value;
                            if (value === MANUAL_COST_SOURCE) {
                                onChange({ costPrice: cost, costSource: MANUAL_COST_SOURCE });
                                return;
                            }
                            const option = list.find((o) => o.source === value);
                            if (option) onChange({ costPrice: option.cost, costSource: option.source });
                        }}
                        className={selectClass}
                    >
                        {!selected && <option value="">Elegir origen del costo…</option>}
                        {missingSaved && (
                            <option value={selected}>
                                {costSourceLabel(selected)} · {formatArs(cost)} (guardado)
                            </option>
                        )}
                        {list.map((o) => (
                            <option key={o.source} value={o.source}>
                                {optionText(o)}
                            </option>
                        ))}
                        <option value={MANUAL_COST_SOURCE}>Otro costo (a mano)</option>
                    </select>
                )}
                {isManual && costInput}
            </label>
            {current && Math.round(current.cost) !== Math.round(cost) && (
                <span className="text-amber-300">
                    Guardado {formatArs(cost)} · hoy {formatArs(current.cost)}{" "}
                    <button
                        type="button"
                        onClick={() => onChange({ costPrice: current.cost, costSource: current.source })}
                        className="underline hover:text-amber-200"
                    >
                        usar el de hoy
                    </button>
                </span>
            )}
            {marginBadge}
        </div>
    );
}
