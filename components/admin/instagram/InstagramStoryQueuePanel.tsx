"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormSection } from "@/components/admin/ui/FormSection";
import { buttonClass } from "@/components/admin/ui/styles";
import type { InstagramStoryQueueItemDTO } from "@/types/shared/instagram";

const STATUS: Record<InstagramStoryQueueItemDTO["status"], { label: string; className: string }> = {
    pending: { label: "Programada", className: "text-gray-300" },
    publishing: { label: "Publicando", className: "text-amber-300" },
    published: { label: "Publicada", className: "text-green-400" },
    failed: { label: "Falló", className: "text-red-400" },
    cancelled: { label: "Cancelada", className: "text-gray-500" },
};

const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString("es-AR", {
        timeZone: "America/Argentina/Buenos_Aires",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });

/** Historias de las ofertas de hoy: programadas, publicadas, y botones para programar o cancelar */
export function InstagramStoryQueuePanel({
    items,
    autoEnabled,
    startTime,
    intervalMinutes,
}: {
    items: InstagramStoryQueueItemDTO[];
    autoEnabled: boolean;
    startTime: string;
    intervalMinutes: number;
}) {
    const router = useRouter();
    const [busy, setBusy] = useState<"schedule" | "cancel" | null>(null);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const pending = items.filter((i) => i.status === "pending").length;
    const active = items.some((i) => ["pending", "publishing", "published"].includes(i.status));

    async function run(action: "schedule" | "cancel") {
        const question =
            action === "schedule"
                ? `¿Programar las historias de las ofertas de hoy? La primera sale ahora y las demás cada ${intervalMinutes} minutos.`
                : `¿Cancelar las ${pending} historias que todavía no salieron?`;
        if (!confirm(question)) return;
        setBusy(action);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/instagram/story-queue", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error");
            setMessage({
                type: "success",
                text:
                    action === "schedule"
                        ? `${data.scheduled} historias programadas. La primera sale en los próximos 5 minutos.`
                        : `${data.cancelled} historias canceladas.`,
            });
            router.refresh();
        } catch (e) {
            setMessage({ type: "error", text: e instanceof Error ? e.message : "Error" });
        } finally {
            setBusy(null);
        }
    }

    return (
        <FormSection
            title="Historias de las ofertas de hoy"
            description={
                autoEnabled
                    ? `Automáticas: desde las ${startTime}, una cada ${intervalMinutes} minutos.`
                    : `Automáticas desactivadas (se activan en Configuración). A mano: una cada ${intervalMinutes} minutos desde ahora.`
            }
            headerActions={
                <div className="flex flex-wrap gap-2">
                    {pending > 0 && (
                        <button type="button" onClick={() => run("cancel")} disabled={busy !== null} className={buttonClass.secondary}>
                            {busy === "cancel" ? "Cancelando…" : "Cancelar pendientes"}
                        </button>
                    )}
                    {!active && (
                        <button type="button" onClick={() => run("schedule")} disabled={busy !== null} className={buttonClass.secondary}>
                            {busy === "schedule" ? "Programando…" : "Programar ahora"}
                        </button>
                    )}
                </div>
            }
        >
            {items.length === 0 ? (
                <p className="text-sm text-gray-400">
                    {autoEnabled ? `Se programan solas a las ${startTime}.` : "Todavía no se programaron historias hoy."}
                </p>
            ) : (
                <ul className="flex flex-col gap-2 text-sm">
                    {items.map((item) => {
                        const meta = STATUS[item.status];
                        return (
                            <li key={item.id} className="flex flex-wrap items-baseline gap-x-3 border-b border-gray-800/60 pb-2">
                                <span className="w-12 font-medium text-white tabular-nums">
                                    {formatTime(item.publishedAt ?? item.scheduledAt)}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-gray-300">{item.productName}</span>
                                <span className={meta.className}>{meta.label}</span>
                                {item.error && <span className="basis-full pl-15 text-xs text-gray-500">{item.error}</span>}
                            </li>
                        );
                    })}
                </ul>
            )}
            {message && (
                <p className={`mt-3 text-sm ${message.type === "success" ? "text-green-400" : "text-red-400"}`}>
                    {message.text}
                </p>
            )}
        </FormSection>
    );
}
