"use client";

import { useEffect, useState } from "react";
import { FormModal } from "@/components/admin/FormModal";
import { buttonClass } from "@/components/admin/ui/styles";
import { formatMoney } from "@/lib/money/money";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import type { QuoteDTO } from "@/types/shared/quote";

interface Props {
    // Presupuesto en USD, tal como está guardado
    quote: QuoteDTO;
    converting: boolean;
    onCancel: () => void;
    onConfirm: (exchangeRate: number) => void;
}

/** Elige con qué cotización se pasa a pesos un presupuesto en USD al convertirlo en venta. */
export function ConvertQuoteDialog({ quote, converting, onCancel, onConfirm }: Props) {
    // undefined = cargando, null = no se pudo obtener
    const [todayRate, setTodayRate] = useState<number | null | undefined>(undefined);
    const [choice, setChoice] = useState<"today" | "quote">("today");
    const quoteRate = quote.exchangeRate && quote.exchangeRate > 1 ? quote.exchangeRate : null;

    useEffect(() => {
        let cancelled = false;
        fetch(`/api/admin/exchange-rate?date=${todayInStoreTimeZone()}`)
            .then((res) => (res.ok ? res.json() : { rate: null }))
            .then((data: { rate: number | null }) => {
                if (!cancelled) setTodayRate(data.rate);
            })
            .catch(() => {
                if (!cancelled) setTodayRate(null);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const rate = choice === "today" ? todayRate : quoteRate;
    const options = [
        { source: "today" as const, label: "Dólar BNA de hoy", rate: todayRate },
        { source: "quote" as const, label: "La del presupuesto", rate: quoteRate },
    ];

    return (
        <FormModal title={`Convertir ${quote.number} en venta`}>
            <p className="mb-4 text-sm text-gray-400">
                El presupuesto es de {formatMoney(quote.total, "USD")} y la venta se registra en pesos. Elegí con qué
                cotización.
            </p>
            <div className="flex flex-col gap-2">
                {options.map((o) => (
                    <label
                        key={o.source}
                        className={`flex items-center gap-3 rounded-lg border p-3 text-sm ${
                            choice === o.source ? "border-brand bg-brand/10" : "border-gray-700"
                        } ${o.rate ? "cursor-pointer text-white" : "text-gray-500"}`}
                    >
                        <input
                            type="radio"
                            name="quote-rate"
                            className="accent-brand"
                            checked={choice === o.source}
                            disabled={!o.rate}
                            onChange={() => setChoice(o.source)}
                        />
                        <span className="flex-1">
                            {o.label}
                            <span className="block text-xs text-gray-400">
                                {o.rate ? formatMoney(o.rate) : o.rate === undefined ? "Consultando..." : "No disponible"}
                            </span>
                        </span>
                        {o.rate && <span className="font-mono font-semibold">{formatMoney(quote.total * o.rate)}</span>}
                    </label>
                ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={onCancel} disabled={converting} className={buttonClass.ghost}>
                    Cancelar
                </button>
                <button
                    type="button"
                    onClick={() => rate && onConfirm(rate)}
                    disabled={!rate || converting}
                    className={buttonClass.primary}
                >
                    {converting ? "Convirtiendo..." : "Convertir en venta"}
                </button>
            </div>
        </FormModal>
    );
}
