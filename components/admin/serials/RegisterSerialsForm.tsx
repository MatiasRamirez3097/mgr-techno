"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass, cardClass, textareaClass } from "@/components/admin/ui/styles";

/**
 * Carga seriales a unidades en stock que no lo tienen (productos que pasaron a serializados
 * con stock por lote). Un serial por línea; sirve escanear uno tras otro.
 */
export function RegisterSerialsForm({ productId, pending }: { productId: string; pending: number }) {
    const router = useRouter();
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [done, setDone] = useState("");

    const serials = text
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError("");
        setDone("");
        try {
            const res = await fetch("/api/admin/serials/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId, serials }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No se pudieron cargar los seriales");
            setDone(`Se cargaron ${serials.length} seriales.`);
            setText("");
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudieron cargar los seriales");
        } finally {
            setBusy(false);
        }
    }

    return (
        <form onSubmit={submit} className={`${cardClass} space-y-3 p-4 sm:p-6`}>
            <div>
                <h3 className="text-base font-bold text-white">Cargar seriales al stock existente</h3>
                <p className="mt-1 text-sm text-gray-400">
                    Hay {pending} unidades en stock sin serial (de antes de marcar el producto como serializado). Hasta
                    cargarlas no se pueden asignar a pedidos. Un serial por línea.
                </p>
            </div>
            <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                className={`${textareaClass} font-mono`}
                rows={Math.min(10, Math.max(3, pending))}
                placeholder={"SN0001\nSN0002"}
                aria-label="Seriales"
            />
            <div className="flex flex-wrap items-center gap-3">
                <button type="submit" disabled={busy || serials.length === 0 || serials.length > pending} className={buttonClass.primary}>
                    {busy ? "Cargando..." : `Cargar ${serials.length || ""} seriales`}
                </button>
                {serials.length > pending && (
                    <span className="text-sm text-amber-300">Son más que las {pending} unidades sin serial.</span>
                )}
                {done && <span className="text-sm text-emerald-300">{done}</span>}
            </div>
            {error && <p className="text-sm text-red-400">{error}</p>}
        </form>
    );
}
