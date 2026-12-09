"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ShippingSettingsDTO } from "@/types/shared/settings";
import { TRACKING_CODE_PLACEHOLDER } from "@/lib/shipping/tracking";
import { inputClass } from "@/components/admin/ui/styles";

const FIELDS: { key: keyof ShippingSettingsDTO; label: string }[] = [
    { key: "andreaniTrackingUrl", label: "Seguimiento de Andreani" },
    { key: "viacargoTrackingUrl", label: "Seguimiento de Vía Cargo" },
];

export function ShippingSettingsForm({ initialSettings }: { initialSettings: ShippingSettingsDTO }) {
    const router = useRouter();
    const [values, setValues] = useState(initialSettings);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const dirty = FIELDS.some(({ key }) => values[key] !== initialSettings[key]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/settings/shipping", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error guardando configuración");
            setValues(data.settings);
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
                <h2 className="text-lg font-semibold text-white">Envíos</h2>
                <p className="text-sm text-gray-400 mt-1">
                    Link del botón &ldquo;Seguir mi envío&rdquo; del email de pedido enviado. Escribí{" "}
                    <code className="text-gray-200">{TRACKING_CODE_PLACEHOLDER}</code> donde va el código de
                    seguimiento.
                </p>
            </div>

            {FIELDS.map(({ key, label }) => (
                <label key={key} className="flex flex-col gap-1.5">
                    <span className="text-sm text-gray-200">{label}</span>
                    <input
                        type="url"
                        required
                        value={values[key]}
                        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                        className={inputClass}
                    />
                </label>
            ))}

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
