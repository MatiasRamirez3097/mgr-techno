"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormSection } from "@/components/admin/ui/FormSection";
import { buttonClass } from "@/components/admin/ui/styles";
import type { InstagramConnectionStatus } from "@/types/shared/instagram";

const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });

type Action = "verify" | "subscribe";

/** Estado de la conexión con Instagram, botón para verificarla y suscripción a los comentarios */
export function InstagramConnectionPanel({ status }: { status: InstagramConnectionStatus }) {
    const router = useRouter();
    const [busy, setBusy] = useState<Action | null>(null);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    async function run(action: Action) {
        setBusy(action);
        setMessage(null);
        try {
            const res = await fetch(`/api/admin/instagram/${action}`, { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error");
            setMessage(
                data.warning
                    ? { type: "error", text: data.warning }
                    : {
                          type: "success",
                          text:
                              action === "verify"
                                  ? `Conectado como @${data.status.username}.`
                                  : "Listo: la cuenta va a recibir los avisos de comentarios y respuestas a historias.",
                      },
            );
            router.refresh();
        } catch (e) {
            setMessage({ type: "error", text: e instanceof Error ? e.message : "Error" });
        } finally {
            setBusy(null);
        }
    }

    return (
        <FormSection
            title="Conexión"
            headerActions={
                status.configured && (
                    <button type="button" onClick={() => run("verify")} disabled={busy !== null} className={buttonClass.secondary}>
                        {busy === "verify" ? "Verificando…" : "Verificar conexión"}
                    </button>
                )
            }
        >
            {!status.configured ? (
                <div className="text-sm text-gray-300">
                    <p>Instagram todavía no está conectado.</p>
                    <p className="mt-2 text-gray-400">
                        Hace falta cargar en Vercel la variable <code>INSTAGRAM_ACCESS_TOKEN</code> (token de usuario
                        del sistema de la app de Meta, con inicio de sesión unificado; no vence) y volver a desplegar.
                        La cuenta se obtiene con el token; <code>INSTAGRAM_USER_ID</code> sólo hace falta si el token
                        tiene varias cuentas asignadas.
                    </p>
                </div>
            ) : (
                <div className="flex flex-col gap-4">
                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                        <div>
                            <dt className="text-gray-400">Cuenta</dt>
                            <dd className="text-white">{status.username ? `@${status.username}` : "Sin verificar todavía"}</dd>
                        </div>
                        <div>
                            <dt className="text-gray-400">Verificada</dt>
                            <dd className="text-white">{status.verifiedAt ? formatDateTime(status.verifiedAt) : "—"}</dd>
                        </div>
                        <div>
                            <dt className="text-gray-400">Token</dt>
                            <dd className="text-white">No vence</dd>
                        </div>
                    </dl>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-800 pt-4 text-sm">
                        <div className="min-w-0">
                            <p className="text-gray-200">Avisos de comentarios y respuestas a historias (respuesta por DM)</p>
                            <p className="text-gray-400">
                                {!status.webhookConfigured
                                    ? "Faltan las variables INSTAGRAM_APP_SECRET e INSTAGRAM_WEBHOOK_VERIFY_TOKEN."
                                    : status.webhookSubscribedAt
                                      ? `Cuenta suscripta el ${formatDateTime(status.webhookSubscribedAt)}.`
                                      : "La cuenta todavía no está suscripta."}
                            </p>
                        </div>
                        {status.webhookConfigured && (
                            <button
                                type="button"
                                onClick={() => run("subscribe")}
                                disabled={busy !== null}
                                className={buttonClass.secondary}
                            >
                                {busy === "subscribe"
                                    ? "Suscribiendo…"
                                    : status.webhookSubscribedAt
                                      ? "Volver a suscribir"
                                      : "Suscribir la cuenta"}
                            </button>
                        )}
                    </div>
                </div>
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
