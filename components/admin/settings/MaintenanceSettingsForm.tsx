"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MaintenanceCard } from "@/components/maintenance/MaintenanceCard";
import {
    buttonClass,
    hintClass,
    inputClass,
    labelClass,
    textareaClass,
} from "@/components/admin/ui/styles";
import type { MaintenanceSettingsDTO } from "@/types/shared/settings";

export function MaintenanceSettingsForm({ initialSettings }: { initialSettings: MaintenanceSettingsDTO }) {
    const router = useRouter();
    const [form, setForm] = useState(initialSettings);
    const [saved, setSaved] = useState(initialSettings);
    const [showPreview, setShowPreview] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const dirty = JSON.stringify(form) !== JSON.stringify(saved);

    function set<K extends keyof MaintenanceSettingsDTO>(key: K, value: MaintenanceSettingsDTO[K]) {
        setForm((f) => ({ ...f, [key]: value }));
        setMessage(null);
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/settings/maintenance", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error guardando configuración");
            setForm(data.settings);
            setSaved(data.settings);
            setMessage({
                type: "success",
                text: data.settings.enabled ? "Guardado: la tienda está en mantenimiento" : "Guardado: la tienda está abierta",
            });
            router.refresh();
        } catch (error) {
            setMessage({ type: "error", text: error instanceof Error ? error.message : "Error guardando configuración" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form
            id="mantenimiento"
            onSubmit={handleSubmit}
            className="bg-gray-900 rounded-2xl border border-gray-800 p-4 sm:p-6 flex flex-col gap-5"
        >
            <div>
                <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-lg font-semibold text-white">Modo mantenimiento</h2>
                    <span
                        className={`text-xs font-medium px-2.5 py-1 rounded-full ${saved.enabled ? "bg-amber-400/10 text-amber-400" : "bg-green-500/10 text-green-400"}`}
                    >
                        {saved.enabled ? "En mantenimiento" : "Tienda abierta"}
                    </span>
                </div>
                <p className="text-sm text-gray-400 mt-1">
                    Muestra un aviso en lugar de la tienda y no deja hacer pedidos. Vos la seguís viendo si iniciaste
                    sesión como administrador.
                </p>
            </div>

            <label className="flex items-center gap-3 min-h-10 cursor-pointer">
                <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(e) => set("enabled", e.target.checked)}
                    className="accent-brand w-5 h-5"
                />
                <span className="text-sm text-gray-200">Poner la tienda en mantenimiento</span>
            </label>

            <label>
                <span className={labelClass}>Título</span>
                <input
                    required
                    maxLength={80}
                    value={form.title}
                    onChange={(e) => set("title", e.target.value)}
                    className={inputClass}
                />
            </label>

            <label>
                <span className={labelClass}>Mensaje</span>
                <textarea
                    required
                    maxLength={600}
                    value={form.message}
                    onChange={(e) => set("message", e.target.value)}
                    className={textareaClass}
                />
            </label>

            <label>
                <span className={labelClass}>Fecha de vuelta (opcional)</span>
                <input
                    type="date"
                    value={form.returnDate}
                    onChange={(e) => set("returnDate", e.target.value)}
                    className={`${inputClass} sm:max-w-52 scheme-dark`}
                />
                <p className={hintClass}>
                    Sin fecha, o si ya pasó, dice “Volvemos pronto”. La tienda no se abre sola: hay que apagar el modo.
                </p>
            </label>

            <label>
                <span className={labelClass}>Texto de contacto (opcional)</span>
                <textarea
                    maxLength={300}
                    value={form.contactText}
                    onChange={(e) => set("contactText", e.target.value)}
                    className={textareaClass}
                />
            </label>

            <label className="flex items-center gap-3 min-h-10 cursor-pointer">
                <input
                    type="checkbox"
                    checked={form.showWhatsapp}
                    onChange={(e) => set("showWhatsapp", e.target.checked)}
                    className="accent-brand w-5 h-5"
                />
                <span className="text-sm text-gray-200">Mostrar el botón de WhatsApp</span>
            </label>

            {showPreview && (
                <div className="bg-black rounded-2xl p-4 flex justify-center">
                    <MaintenanceCard settings={form} />
                </div>
            )}

            {message && (
                <p role="status" className={`text-sm ${message.type === "success" ? "text-green-400" : "text-red-400"}`}>
                    {message.text}
                </p>
            )}

            <div className="flex flex-wrap gap-3">
                <button type="submit" disabled={!dirty || saving} className={buttonClass.primary}>
                    {saving ? "Guardando..." : "Guardar"}
                </button>
                <button type="button" onClick={() => setShowPreview((v) => !v)} className={buttonClass.secondary}>
                    {showPreview ? "Ocultar vista previa" : "Vista previa"}
                </button>
            </div>
        </form>
    );
}
