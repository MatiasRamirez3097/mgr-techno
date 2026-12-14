"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass } from "@/components/admin/ui/styles";

type Result = {
    serials: number;
    normalized: number;
    reconstructedEvents: number;
    conflicts: { productId: string; serialNormalized: string; serials: string[] }[];
};

/** Aviso para correr una vez la migración de los seriales cargados antes del historial. */
export function SerialMigrationBanner({ pending }: { pending: number }) {
    const router = useRouter();
    const [running, setRunning] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState<Result | null>(null);

    async function run() {
        setRunning(true);
        setError("");
        try {
            const res = await fetch("/api/admin/serials/migrate", { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error migrando los seriales");
            setResult(data);
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error migrando los seriales");
        } finally {
            setRunning(false);
        }
    }

    return (
        <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
            {result ? (
                <div className="space-y-2">
                    <p>
                        Listo: {result.serials} seriales revisados, {result.normalized} normalizados y{" "}
                        {result.reconstructedEvents} movimientos reconstruidos.
                    </p>
                    {result.conflicts.length > 0 && (
                        <div>
                            <p className="font-semibold">
                                Seriales repetidos dentro del mismo producto (corregilos a mano):
                            </p>
                            <ul className="list-disc pl-5 font-mono text-xs">
                                {result.conflicts.map((c) => (
                                    <li key={`${c.productId}-${c.serialNormalized}`}>{c.serials.join(" / ")}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p>
                        Hay que preparar los seriales cargados antes del historial
                        {pending > 0 ? ` (${pending} sin normalizar)` : ""}: se normalizan, el serial pasa a ser único
                        por producto y se reconstruyen sus ingresos y ventas. Se hace una sola vez.
                    </p>
                    <button type="button" onClick={run} disabled={running} className={buttonClass.primary}>
                        {running ? "Preparando..." : "Preparar seriales"}
                    </button>
                </div>
            )}
            {error && <p className="mt-2 text-red-300">{error}</p>}
        </div>
    );
}
