"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";
import type { PriceAdjustmentDTO } from "@/types/shared/dollarAdjustment";

const dateTime = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Ajustes ya aplicados, con la opción de deshacerlos. */
export function PriceAdjustmentHistory({ adjustments }: { adjustments: PriceAdjustmentDTO[] }) {
    const router = useRouter();
    const [busyId, setBusyId] = useState<string | null>(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    if (adjustments.length === 0) return null;

    async function undo(adjustment: PriceAdjustmentDTO) {
        if (
            !confirm(
                `Se vuelve al precio anterior en ${adjustment.count} producto(s). ` +
                    "Los que hayas cambiado después quedan como están. ¿Continuar?",
            )
        ) {
            return;
        }
        setBusyId(adjustment.id);
        setError("");
        setNotice("");
        try {
            // De a tandas: cada producto recalcula sus combos
            let remaining = 1;
            while (remaining > 0) {
                const res = await fetch("/api/admin/pricing/dollar/undo", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: adjustment.id }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || "Error deshaciendo el ajuste");
                remaining = data.remaining;
                if (data.automationPaused) {
                    setNotice("El ajuste automático pasó a \"Sólo avisar\", para que no vuelva a subir estos precios.");
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error deshaciendo el ajuste");
        } finally {
            setBusyId(null);
            router.refresh();
        }
    }

    return (
        <section className={`${cardClass} mt-8 p-4 sm:p-6`}>
            <h2 className="mb-3 text-base font-bold text-white">Ajustes aplicados</h2>
            <ul className="divide-y divide-gray-800">
                {adjustments.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                        <div>
                            <p className="text-white">
                                {dateTime(a.createdAt)} · {a.count} producto(s) · dólar a ${a.rate.toLocaleString("es-AR")}
                            </p>
                            <p className="text-xs text-gray-500">
                                {a.actor}
                                {a.undoneAt &&
                                    ` · deshecho el ${dateTime(a.undoneAt)}${
                                        a.undoSkipped > 0 ? ` (${a.undoSkipped} quedaron como estaban)` : ""
                                    }`}
                            </p>
                        </div>
                        {!a.undoneAt && (
                            <button
                                type="button"
                                onClick={() => undo(a)}
                                disabled={busyId !== null}
                                className={buttonClass.secondary}
                            >
                                {busyId === a.id ? "Deshaciendo..." : "Deshacer"}
                            </button>
                        )}
                    </li>
                ))}
            </ul>
            {notice && <p className="mt-2 text-sm text-amber-300">{notice}</p>}
            {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        </section>
    );
}
