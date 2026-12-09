"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormSection } from "@/components/admin/ui/FormSection";
import { buttonClass } from "@/components/admin/ui/styles";
import type { InstagramConnectionStatus } from "@/types/shared/instagram";

const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });

/** Estado de la conexión con Instagram y botón para verificarla (renueva el token) */
export function InstagramConnectionPanel({ status }: { status: InstagramConnectionStatus }) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    async function verify() {
        setBusy(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/instagram/refresh-token", { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error");
            setMessage({ type: "success", text: `Conectado como @${data.status.username}. Token renovado.` });
            router.refresh();
        } catch (e) {
            setMessage({ type: "error", text: e instanceof Error ? e.message : "Error" });
        } finally {
            setBusy(false);
        }
    }

    return (
        <FormSection
            title="Conexión"
            headerActions={
                status.configured && (
                    <button type="button" onClick={verify} disabled={busy} className={buttonClass.secondary}>
                        {busy ? "Verificando…" : "Verificar conexión"}
                    </button>
                )
            }
        >
            {!status.configured ? (
                <div className="text-sm text-gray-300">
                    <p>Instagram todavía no está conectado.</p>
                    <p className="mt-2 text-gray-400">
                        Hace falta cargar en Vercel las variables <code>INSTAGRAM_ACCESS_TOKEN</code> (token de larga
                        duración de la app de Meta) e <code>INSTAGRAM_USER_ID</code> (opcional: si falta, se obtiene con
                        el token) y volver a desplegar.
                    </p>
                </div>
            ) : (
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <div>
                        <dt className="text-gray-400">Cuenta</dt>
                        <dd className="text-white">{status.username ? `@${status.username}` : "Sin verificar todavía"}</dd>
                    </div>
                    <div>
                        <dt className="text-gray-400">Token renovado</dt>
                        <dd className="text-white">
                            {status.tokenRefreshedAt ? formatDateTime(status.tokenRefreshedAt) : "Nunca (lo renueva el cron)"}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-gray-400">Vence</dt>
                        <dd className="text-white">{status.tokenExpiresAt ? formatDateTime(status.tokenExpiresAt) : "—"}</dd>
                    </div>
                </dl>
            )}
            {status.lastError && (
                <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                    Último error{status.lastErrorAt ? ` (${formatDateTime(status.lastErrorAt)})` : ""}: {status.lastError}
                </p>
            )}
            {message && (
                <p className={`mt-3 text-sm ${message.type === "success" ? "text-green-400" : "text-red-400"}`}>
                    {message.text}
                </p>
            )}
        </FormSection>
    );
}
