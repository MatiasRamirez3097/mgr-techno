"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass, cardClass, inputClass } from "@/components/admin/ui/styles";
import { saveOrderStatus } from "./OrderStatusControl";

interface Props {
    orderId: string;
    status: string;
    trackingCode?: string;
    // Link armado en el servidor con las plantillas de /admin/settings; null si el correo no tiene
    trackingUrl: string | null;
}

/** Código de seguimiento de una orden enviada: verlo, abrir el link y corregirlo. */
export function OrderTrackingCode({ orderId, status, trackingCode, trackingUrl }: Props) {
    const router = useRouter();
    const [editing, setEditing] = useState(false);
    const [code, setCode] = useState(trackingCode || "");
    // Sólo tiene sentido reenviar mientras está en camino
    const canNotify = status === "shipped";
    const [notify, setNotify] = useState(canNotify);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setError("");
        setSuccess("");
        try {
            await saveOrderStatus(orderId, undefined, {
                trackingCode: code,
                notifyCustomer: canNotify && notify && Boolean(code.trim()),
            });
            setEditing(false);
            setSuccess(canNotify && notify && code.trim() ? "Guardado y enviado al cliente" : "Guardado");
            router.refresh();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "No se pudo guardar el código");
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className={`${cardClass} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm text-gray-400">Código de seguimiento</p>
                    {trackingCode ? (
                        <p className="mt-0.5 break-all font-mono text-white">{trackingCode}</p>
                    ) : (
                        <p className="mt-0.5 text-sm text-gray-500">Sin cargar</p>
                    )}
                </div>
                {!editing && (
                    <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1">
                        {trackingUrl && (
                            <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className={buttonClass.secondary}>
                                Ver en el correo ↗
                            </a>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                setCode(trackingCode || "");
                                setEditing(true);
                                setSuccess("");
                            }}
                            className={buttonClass.secondary}
                        >
                            {trackingCode ? "Editar" : "Cargar código"}
                        </button>
                    </div>
                )}
            </div>

            {editing && (
                <form onSubmit={save} className="mt-3 flex flex-col gap-3 border-t border-gray-800 pt-3">
                    <input
                        autoFocus
                        aria-label="Código de seguimiento"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        autoComplete="off"
                        className={`${inputClass} font-mono sm:max-w-sm`}
                    />
                    {canNotify && (
                        <label className="flex items-center gap-2 text-sm text-gray-300">
                            <input
                                type="checkbox"
                                checked={notify}
                                onChange={(e) => setNotify(e.target.checked)}
                                className="h-4 w-4 accent-brand"
                            />
                            Reenviar el email de &ldquo;pedido enviado&rdquo; con el código
                        </label>
                    )}
                    <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1">
                        <button type="submit" disabled={saving} className={buttonClass.primary}>
                            {saving ? "Guardando..." : "Guardar"}
                        </button>
                        <button
                            type="button"
                            onClick={() => setEditing(false)}
                            disabled={saving}
                            className={buttonClass.secondary}
                        >
                            Cancelar
                        </button>
                    </div>
                </form>
            )}

            {(error || success) && (
                <p className={`mt-3 text-sm ${error ? "text-red-400" : "text-green-400"}`}>{error || success}</p>
            )}
        </section>
    );
}
