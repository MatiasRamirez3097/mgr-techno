"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass, cardClass, inputClass, selectClass, textareaClass } from "@/components/admin/ui/styles";
import {
    RMA_RESOLUTIONS,
    RMA_RESOLUTION_LABELS,
    RMA_STATUS_META,
    RMA_UNIT_DESTINATIONS,
    RMA_UNIT_DESTINATION_LABELS,
    getNextRmaStatuses,
    suggestedUnitDestination,
    type RmaResolution,
    type RmaStatus,
    type RmaUnitDestination,
} from "@/lib/rma/rma";
import { rmaStatusNotifies } from "@/lib/rma/rmaEmail";

// Texto del botón para pasar a cada estado
const ACTION_LABELS: Partial<Record<RmaStatus, string>> = {
    open: "Aceptar solicitud",
    received: "Recibí el equipo",
    diagnosing: "Pasar a revisión",
    resolved: "Resolver",
    closed: "Entregado / cerrar",
    cancelled: "Cancelar caso",
};

async function post(url: string, body: unknown) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "No se pudo guardar");
}

/** Cambios de estado (con resolución y destino de la unidad) y notas del caso. */
export function RmaActions({
    id,
    status,
    hasUnit,
    customerEmail = "",
}: {
    id: string;
    status: RmaStatus;
    hasUnit: boolean;
    // Para ofrecer el aviso por email
    customerEmail?: string;
}) {
    const router = useRouter();
    const [target, setTarget] = useState<RmaStatus | null>(null);
    const [note, setNote] = useState("");
    const [notePublic, setNotePublic] = useState(false);
    const [notify, setNotify] = useState(true);
    const [resolution, setResolution] = useState<RmaResolution>("repaired");
    const [destination, setDestination] = useState<RmaUnitDestination>("customer");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const [noteText, setNoteText] = useState("");
    const [noteIsPublic, setNoteIsPublic] = useState(false);

    const next = getNextRmaStatuses(status);

    async function run(action: () => Promise<void>, after: () => void) {
        setBusy(true);
        setError("");
        try {
            await action();
            after();
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo guardar");
        } finally {
            setBusy(false);
        }
    }

    function confirmStatus(e: React.FormEvent) {
        e.preventDefault();
        if (!target) return;
        run(
            () =>
                post(`/api/admin/rma/${id}/status`, {
                    status: target,
                    note,
                    notePublic,
                    notifyCustomer: notify,
                    ...(target === "resolved" ? { resolution, unitDestination: destination } : {}),
                }),
            () => {
                setTarget(null);
                setNote("");
                setNotePublic(false);
                setNotify(true);
            },
        );
    }

    return (
        <div className="flex flex-col gap-4">
            {next.length > 0 && (
                <section className={`${cardClass} flex flex-col gap-3 p-4 sm:p-6`}>
                    <h2 className="text-base font-bold text-white">Siguiente paso</h2>
                    <div className="flex flex-wrap gap-2">
                        {next.map((s) => (
                            <button
                                key={s}
                                type="button"
                                onClick={() => setTarget(target === s ? null : s)}
                                className={
                                    s === "cancelled"
                                        ? buttonClass.danger
                                        : target === s
                                          ? buttonClass.primary
                                          : buttonClass.secondary
                                }
                            >
                                {ACTION_LABELS[s] ?? RMA_STATUS_META[s].label}
                            </button>
                        ))}
                    </div>

                    {target && (
                        <form onSubmit={confirmStatus} className="flex flex-col gap-3 border-t border-gray-800 pt-3">
                            {target === "resolved" && (
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <label className="block text-sm text-gray-300">
                                        Resolución
                                        <select
                                            className={`${selectClass} mt-1`}
                                            value={resolution}
                                            onChange={(e) => {
                                                const r = e.target.value as RmaResolution;
                                                setResolution(r);
                                                setDestination(suggestedUnitDestination(r));
                                            }}
                                        >
                                            {RMA_RESOLUTIONS.map((r) => (
                                                <option key={r} value={r}>
                                                    {RMA_RESOLUTION_LABELS[r]}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    {hasUnit && (
                                        <label className="block text-sm text-gray-300">
                                            La unidad recibida
                                            <select
                                                className={`${selectClass} mt-1`}
                                                value={destination}
                                                onChange={(e) => setDestination(e.target.value as RmaUnitDestination)}
                                            >
                                                {RMA_UNIT_DESTINATIONS.map((d) => (
                                                    <option key={d} value={d}>
                                                        {RMA_UNIT_DESTINATION_LABELS[d]}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    )}
                                </div>
                            )}
                            {target === "cancelled" && hasUnit && (
                                <p className="text-xs text-gray-400">Si el equipo está en el local, vuelve a figurar como del cliente.</p>
                            )}
                            <textarea
                                className={textareaClass}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder={target === "resolved" ? "Detalle de la resolución (opcional)" : "Nota (opcional)"}
                            />
                            <label className="flex items-center gap-2 text-sm text-gray-300">
                                <input
                                    type="checkbox"
                                    checked={notePublic}
                                    onChange={(e) => setNotePublic(e.target.checked)}
                                    className="h-4 w-4 accent-brand"
                                />
                                Mostrar la nota al cliente en la consulta de estado
                                {notify && customerEmail && rmaStatusNotifies(target) ? " y en el email" : ""}
                            </label>
                            {customerEmail && rmaStatusNotifies(target) && (
                                <label className="flex items-center gap-2 text-sm text-gray-300">
                                    <input
                                        type="checkbox"
                                        checked={notify}
                                        onChange={(e) => setNotify(e.target.checked)}
                                        className="h-4 w-4 accent-brand"
                                    />
                                    Avisar al cliente por email ({customerEmail})
                                </label>
                            )}
                            <div>
                                <button type="submit" disabled={busy} className={target === "cancelled" ? buttonClass.danger : buttonClass.primary}>
                                    {busy ? "Guardando..." : `Confirmar: ${RMA_STATUS_META[target].label}`}
                                </button>
                            </div>
                        </form>
                    )}
                </section>
            )}

            <form
                className={`${cardClass} flex flex-col gap-3 p-4 sm:p-6`}
                onSubmit={(e) => {
                    e.preventDefault();
                    run(
                        () => post(`/api/admin/rma/${id}/notes`, { text: noteText, public: noteIsPublic }),
                        () => {
                            setNoteText("");
                            setNoteIsPublic(false);
                        },
                    );
                }}
            >
                <h2 className="text-base font-bold text-white">Agregar nota</h2>
                <input
                    className={inputClass}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Ej: probado en otra PC, mismo problema"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-sm text-gray-300">
                        <input
                            type="checkbox"
                            checked={noteIsPublic}
                            onChange={(e) => setNoteIsPublic(e.target.checked)}
                            className="h-4 w-4 accent-brand"
                        />
                        Visible para el cliente
                    </label>
                    <button type="submit" disabled={busy || !noteText.trim()} className={buttonClass.secondary}>
                        Agregar
                    </button>
                </div>
            </form>

            {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
    );
}
