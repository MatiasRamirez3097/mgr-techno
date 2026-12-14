"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { inputClass } from "@/components/admin/ui/styles";
import type { WarrantySettingsDTO } from "@/types/shared/settings";

export function WarrantySettingsForm({ initialSettings }: { initialSettings: WarrantySettingsDTO }) {
    const router = useRouter();
    const [months, setMonths] = useState(String(initialSettings.defaultWarrantyMonths));
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const dirty = Number(months) !== initialSettings.defaultWarrantyMonths;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/settings/warranty", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ defaultWarrantyMonths: Number(months) }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error guardando configuración");
            setMessage({ type: "success", text: "Configuración guardada" });
            router.refresh();
        } catch (error) {
            setMessage({ type: "error", text: error instanceof Error ? error.message : "Error guardando configuración" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="bg-gray-900 rounded-2xl border border-gray-800 p-4 sm:p-6 flex flex-col gap-5">
            <div>
                <h2 className="text-lg font-semibold text-white">Garantía</h2>
                <p className="text-sm text-gray-400 mt-1">
                    Meses de garantía al cliente para los productos que no definen la suya (se cambia en cada producto,
                    en Precios y stock). Se usa para saber si un serial sigue en garantía.
                </p>
            </div>

            <label className="block">
                <span className="block text-sm text-gray-300 mb-1">Garantía por defecto (meses)</span>
                <input
                    type="number"
                    min={0}
                    max={120}
                    step={1}
                    value={months}
                    onChange={(e) => setMonths(e.target.value)}
                    className={`${inputClass} sm:max-w-40`}
                />
            </label>

            {message && (
                <p className={`text-sm ${message.type === "success" ? "text-green-400" : "text-red-400"}`}>{message.text}</p>
            )}

            <div>
                <button
                    type="submit"
                    disabled={!dirty || saving || months === ""}
                    className="w-full sm:w-auto min-h-10 bg-brand hover:opacity-90 disabled:opacity-50 text-white font-medium rounded-lg px-5 py-2 transition-opacity"
                >
                    {saving ? "Guardando..." : "Guardar"}
                </button>
            </div>
        </form>
    );
}
