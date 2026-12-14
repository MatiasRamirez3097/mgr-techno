"use client";

import { useState } from "react";
import type { PublicRmaStatusDTO } from "@/types/shared/rma";

const input =
    "w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-500 focus:border-brand";

const date = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Consulta del estado de un caso con número + documento. */
export function RmaStatusLookup() {
    const [number, setNumber] = useState("");
    const [document, setDocument] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState<PublicRmaStatusDTO | null>(null);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setLoading(true);
        setError("");
        setResult(null);
        try {
            const res = await fetch("/api/rma/status", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ number, document }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No pudimos consultar el estado");
            setResult(data.data);
        } catch (err) {
            setError(err instanceof Error ? err.message : "No pudimos consultar el estado");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <form onSubmit={submit} className="grid grid-cols-1 gap-3 rounded-2xl border border-gray-800 bg-gray-900 p-5 sm:grid-cols-[1fr_1fr_auto] sm:p-6">
                <input className={`${input} font-mono`} value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Número de RMA (ej: RMA-0012)" aria-label="Número de RMA" required />
                <input className={input} value={document} onChange={(e) => setDocument(e.target.value)} placeholder="Tu DNI o CUIT" aria-label="Documento" required inputMode="numeric" />
                <button type="submit" disabled={loading} className="rounded-xl bg-brand px-6 py-2.5 font-medium text-white hover:opacity-90 disabled:opacity-50">
                    {loading ? "Buscando..." : "Consultar"}
                </button>
            </form>

            {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

            {result && (
                <section className="rounded-2xl border border-gray-800 bg-gray-900 p-5 sm:p-6">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h2 className="font-mono text-lg font-bold text-white">{result.number}</h2>
                        <span className="rounded-full border border-brand/40 bg-brand/15 px-3 py-1 text-sm font-semibold text-white">
                            {result.statusLabel}
                        </span>
                    </div>
                    <p className="mt-1 text-sm text-gray-300">
                        {result.productName}
                        {result.serialNumber && <span className="font-mono"> · S/N {result.serialNumber}</span>}
                    </p>
                    {result.resolution && <p className="mt-2 text-sm text-emerald-300">Resolución: {result.resolution}</p>}

                    <ol className="relative mt-5 ml-2 space-y-4 border-l border-gray-800 pl-5">
                        {[...result.events].reverse().map((e, i) => (
                            <li key={i} className="relative">
                                <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand" />
                                <p className="text-sm font-medium text-white">{e.statusLabel ?? "Novedad"}</p>
                                <p className="text-xs text-gray-400">{date(e.at)}</p>
                                {e.text && <p className="mt-0.5 whitespace-pre-line text-sm text-gray-300">{e.text}</p>}
                            </li>
                        ))}
                    </ol>
                </section>
            )}
        </div>
    );
}
