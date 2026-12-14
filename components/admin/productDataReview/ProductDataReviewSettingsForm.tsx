"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProductDataReviewSettingsDTO } from "@/types/shared/settings";

export function ProductDataReviewSettingsForm({ initialSettings }: { initialSettings: ProductDataReviewSettingsDTO }) {
    const router = useRouter();
    const [requiresApproval, setRequiresApproval] = useState(initialSettings.productDataReviewRequiresApproval);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const dirty = requiresApproval !== initialSettings.productDataReviewRequiresApproval;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/settings/product-data-review", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productDataReviewRequiresApproval: requiresApproval }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error guardando configuración");
            setMessage({ type: "success", text: "Configuración guardada" });
            router.refresh();
        } catch (error) {
            setMessage({
                type: "error",
                text: error instanceof Error ? error.message : "Error guardando configuración",
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form
            onSubmit={handleSubmit}
            className="bg-gray-900 rounded-2xl border border-gray-800 p-4 sm:p-6 flex flex-col gap-5"
        >
            <div>
                <h2 className="text-lg font-semibold text-white">Revisión de datos de productos</h2>
                <p className="text-sm text-gray-400 mt-1">
                    Peso, medidas, GTIN, MPN y marca que investiga la tarea programada en la nube de Claude.
                </p>
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
                <input
                    type="checkbox"
                    checked={requiresApproval}
                    onChange={(e) => setRequiresApproval(e.target.checked)}
                    className="mt-1 h-5 w-5 accent-brand"
                />
                <span>
                    <span className="block text-sm text-gray-200">Requerir aprobación antes de aplicar</span>
                    <span className="block text-sm text-gray-400 mt-0.5">
                        Los cambios quedan en Productos → Revisión de datos para elegir, campo por campo, si se usa el
                        valor nuevo o se conserva el anterior. Apagado se aplican solos, salvo los de confianza baja.
                    </span>
                </span>
            </label>

            {message && (
                <p className={`text-sm ${message.type === "success" ? "text-green-400" : "text-red-400"}`}>
                    {message.text}
                </p>
            )}

            <div>
                <button
                    type="submit"
                    disabled={!dirty || saving}
                    className="w-full sm:w-auto min-h-10 bg-brand hover:opacity-90 disabled:opacity-50 text-white font-medium rounded-lg px-5 py-2 transition-opacity"
                >
                    {saving ? "Guardando..." : "Guardar"}
                </button>
            </div>
        </form>
    );
}
