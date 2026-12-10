"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass } from "@/components/admin/ui/styles";

/** Trae ya las métricas de Instagram de los posts (el cron diario también lo hace) */
export function InstagramInsightsButton() {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    async function refresh() {
        setBusy(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/instagram/insights", { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error");
            const { updated, failed } = data.result as { updated: number; failed: number };
            setMessage({
                type: failed > 0 ? "error" : "success",
                text: `${updated} ${updated === 1 ? "post actualizado" : "posts actualizados"}${
                    failed > 0 ? `, ${failed} con error` : ""
                }.`,
            });
            router.refresh();
        } catch (e) {
            setMessage({ type: "error", text: e instanceof Error ? e.message : "Error" });
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="flex flex-wrap items-center gap-3">
            {message && (
                <span className={`text-sm ${message.type === "success" ? "text-green-400" : "text-amber-300"}`}>
                    {message.text}
                </span>
            )}
            <button type="button" onClick={refresh} disabled={busy} className={buttonClass.secondary}>
                {busy ? "Actualizando…" : "Actualizar métricas"}
            </button>
        </div>
    );
}
