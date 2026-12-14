"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass, inputClass } from "@/components/admin/ui/styles";
import type { SerialStatus } from "@/types/shared/serial";

type Mode = null | "edit" | "defective";

async function send(url: string, method: string, body: unknown) {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "No se pudo guardar");
}

/** Correcciones sobre una unidad: editar el serial y marcarla defectuosa o disponible. */
export function SerialActions({ id, serialNumber, status }: { id: string; serialNumber: string; status: SerialStatus }) {
    const router = useRouter();
    const [mode, setMode] = useState<Mode>(null);
    const [value, setValue] = useState(serialNumber);
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function run(action: () => Promise<void>, nextUrl?: string) {
        setBusy(true);
        setError("");
        try {
            await action();
            setMode(null);
            if (nextUrl) router.push(nextUrl);
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo guardar");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
                <button type="button" className={buttonClass.secondary} onClick={() => setMode(mode === "edit" ? null : "edit")}>
                    Corregir serial
                </button>
                {status === "available" && (
                    <button
                        type="button"
                        className={buttonClass.danger}
                        onClick={() => setMode(mode === "defective" ? null : "defective")}
                    >
                        Marcar defectuoso
                    </button>
                )}
                {status === "defective" && (
                    <button
                        type="button"
                        disabled={busy}
                        className={buttonClass.secondary}
                        onClick={() =>
                            run(() => send(`/api/admin/serials/${id}/condition`, "POST", { defective: false }))
                        }
                    >
                        Volver a stock
                    </button>
                )}
            </div>

            {mode === "edit" && (
                <form
                    className="flex flex-col gap-2 sm:flex-row"
                    onSubmit={(e) => {
                        e.preventDefault();
                        run(
                            () => send(`/api/admin/serials/${id}`, "PATCH", { serialNumber: value }),
                            `/admin/inventory/serials?id=${id}`,
                        );
                    }}
                >
                    <input
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        className={`${inputClass} font-mono`}
                        aria-label="Serial corregido"
                        autoFocus
                    />
                    <button type="submit" disabled={busy || !value.trim()} className={buttonClass.primary}>
                        Guardar
                    </button>
                </form>
            )}

            {mode === "defective" && (
                <form
                    className="flex flex-col gap-2 sm:flex-row"
                    onSubmit={(e) => {
                        e.preventDefault();
                        run(() => send(`/api/admin/serials/${id}/condition`, "POST", { defective: true, reason }));
                    }}
                >
                    <input
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className={inputClass}
                        placeholder="Falla (ej: no enciende)"
                        aria-label="Falla"
                        autoFocus
                    />
                    <button type="submit" disabled={busy || !reason.trim()} className={buttonClass.danger}>
                        Confirmar
                    </button>
                </form>
            )}

            {mode === "defective" && (
                <p className="text-xs text-gray-400">La unidad sale del stock vendible hasta que la vuelvas a stock.</p>
            )}
            {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
    );
}
