"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ShippingSettingsDTO } from "@/types/shared/settings";
import { TRACKING_CODE_PLACEHOLDER } from "@/lib/shipping/tracking";
import { inputClass } from "@/components/admin/ui/styles";

type Sender = ShippingSettingsDTO["andreaniSender"];
type Origin = ShippingSettingsDTO["andreaniOrigin"];

const URL_FIELDS: { key: "andreaniTrackingUrl" | "viacargoTrackingUrl"; label: string }[] = [
    { key: "andreaniTrackingUrl", label: "Seguimiento de Andreani" },
    { key: "viacargoTrackingUrl", label: "Seguimiento de Vía Cargo" },
];

const SENDER_FIELDS: { key: keyof Sender; label: string; type?: string; className?: string }[] = [
    { key: "fullName", label: "Nombre completo o razón social", className: "sm:col-span-2" },
    { key: "documentType", label: "Tipo de documento" },
    { key: "documentNumber", label: "Número de documento" },
    { key: "email", label: "Email", type: "email" },
    { key: "phone", label: "Teléfono", type: "tel" },
];

const ORIGIN_FIELDS: { key: keyof Origin; label: string; className?: string }[] = [
    { key: "street", label: "Calle" },
    { key: "number", label: "Número" },
    { key: "city", label: "Localidad" },
    { key: "postcode", label: "Código postal" },
    { key: "region", label: "Provincia" },
    { key: "extra", label: "Entre calles (opcional)" },
];

export function ShippingSettingsForm({ initialSettings }: { initialSettings: ShippingSettingsDTO }) {
    const router = useRouter();
    const [values, setValues] = useState(initialSettings);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const dirty = JSON.stringify(values) !== JSON.stringify(initialSettings);

    const setSender = (key: keyof Sender, value: string) =>
        setValues((v) => ({ ...v, andreaniSender: { ...v.andreaniSender, [key]: value } }));
    const setOrigin = (key: keyof Origin, value: string) =>
        setValues((v) => ({ ...v, andreaniOrigin: { ...v.andreaniOrigin, [key]: value } }));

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

            {URL_FIELDS.map(({ key, label }) => (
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

            <fieldset className="flex flex-col gap-3 border-t border-gray-800 pt-4">
                <legend className="text-sm font-semibold text-white">Etiquetas de Andreani · remitente</legend>
                <p className="text-xs text-gray-500">Figura como quien envía en la etiqueta.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                    {SENDER_FIELDS.map(({ key, label, type, className }) => (
                        <label key={key} className={`flex flex-col gap-1.5 ${className || ""}`}>
                            <span className="text-sm text-gray-300">{label}</span>
                            <input
                                type={type || "text"}
                                value={values.andreaniSender[key]}
                                onChange={(e) => setSender(key, e.target.value)}
                                className={inputClass}
                            />
                        </label>
                    ))}
                </div>
            </fieldset>

            <fieldset className="flex flex-col gap-3 border-t border-gray-800 pt-4">
                <legend className="text-sm font-semibold text-white">Etiquetas de Andreani · origen</legend>
                <p className="text-xs text-gray-500">Dirección desde donde se despacha.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                    {ORIGIN_FIELDS.map(({ key, label, className }) => (
                        <label key={key} className={`flex flex-col gap-1.5 ${className || ""}`}>
                            <span className="text-sm text-gray-300">{label}</span>
                            <input
                                value={values.andreaniOrigin[key]}
                                onChange={(e) => setOrigin(key, e.target.value)}
                                className={inputClass}
                            />
                        </label>
                    ))}
                </div>
            </fieldset>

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
