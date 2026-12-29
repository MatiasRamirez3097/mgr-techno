"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass, inputClass } from "@/components/admin/ui/styles";
import { formatMoney } from "@/lib/money/money";

interface Props {
    purchaseId: string;
    exchangeRate: number;
    // Dólar oficial (venta) del día del comprobante; null si no se pudo obtener
    suggestedRate: number | null;
    onCorrected: (rate: number) => void;
}

/** Corrige la cotización de una compra en USD ya recibida, junto con el costo en pesos de su inventario. */
export function CorrectExchangeRate({ purchaseId, exchangeRate, suggestedRate, onCorrected }: Props) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [rate, setRate] = useState("");
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const save = async () => {
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch(`/api/admin/purchases/${purchaseId}/exchange-rate`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ exchangeRate: Number(rate) }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.error || "No se pudo corregir la cotización");
            onCorrected(json.data.exchangeRate);
            setMessage({ ok: true, text: `Cotización corregida (${json.data.updatedLots} costos recalculados)` });
            setOpen(false);
            router.refresh();
        } catch (e: unknown) {
            setMessage({ ok: false, text: e instanceof Error ? e.message : "No se pudo corregir la cotización" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="mt-2 flex flex-col gap-2 text-xs">
            {open ? (
                <>
                    <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label="Cotización correcta"
                        value={rate}
                        onChange={(e) => setRate(e.target.value)}
                        className={inputClass}
                    />
                    <p className="text-gray-500">
                        {suggestedRate && `BNA venta de ese día: ${formatMoney(suggestedRate)}. `}
                        También se recalcula el costo en pesos de lo que entró con esta compra.
                    </p>
                    <div className="flex gap-2">
                        <button type="button" onClick={save} disabled={saving || !(Number(rate) > 1)} className={buttonClass.primary}>
                            {saving ? "Guardando..." : "Corregir"}
                        </button>
                        <button type="button" onClick={() => setOpen(false)} disabled={saving} className={buttonClass.ghost}>
                            Cancelar
                        </button>
                    </div>
                </>
            ) : (
                <button
                    type="button"
                    onClick={() => {
                        setRate(String(exchangeRate > 1 ? exchangeRate : (suggestedRate ?? "")));
                        setMessage(null);
                        setOpen(true);
                    }}
                    className="self-start text-brand hover:underline"
                >
                    Corregir cotización
                </button>
            )}
            {message && <p className={message.ok ? "text-green-400" : "text-red-400"}>{message.text}</p>}
        </div>
    );
}
