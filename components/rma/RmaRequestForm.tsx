"use client";

import { useState } from "react";
import Link from "next/link";

const input =
    "w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-500 focus:border-brand";
const label = "mb-1 block text-sm font-medium text-gray-300";

/** Formulario público para pedir una garantía. */
export function RmaRequestForm() {
    const [form, setForm] = useState({
        name: "",
        document: "",
        email: "",
        phone: "",
        orderRef: "",
        serialNumber: "",
        productName: "",
        issue: "",
        website: "",
    });
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [number, setNumber] = useState<string | null>(null);

    const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm((f) => ({ ...f, [key]: e.target.value }));

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setSending(true);
        setError("");
        try {
            const res = await fetch("/api/rma/request", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No pudimos registrar la solicitud");
            setNumber(data.number ?? "");
        } catch (err) {
            setError(err instanceof Error ? err.message : "No pudimos registrar la solicitud");
        } finally {
            setSending(false);
        }
    }

    if (number !== null) {
        return (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
                <h2 className="text-xl font-bold text-white">Recibimos tu solicitud</h2>
                {number && (
                    <p className="mt-3 text-gray-200">
                        Tu número de caso es <span className="font-mono text-2xl font-bold text-white">{number}</span>
                    </p>
                )}
                <p className="mt-3 text-sm text-gray-300">
                    Guardalo: con ese número y tu documento podés consultar el estado. Te vamos a contactar para coordinar
                    el envío o la entrega del equipo. No lo mandes antes de que te confirmemos.
                </p>
                <Link
                    href="/garantia/estado"
                    className="mt-5 inline-flex rounded-xl bg-brand px-6 py-3 font-medium text-white hover:opacity-90"
                >
                    Consultar estado
                </Link>
            </div>
        );
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-6">
            <fieldset className="grid grid-cols-1 gap-4 rounded-2xl border border-gray-800 bg-gray-900 p-5 sm:grid-cols-2 sm:p-6">
                <legend className="px-1 text-sm font-semibold text-white">Tus datos</legend>
                <div className="sm:col-span-2">
                    <label className={label} htmlFor="rma-name">Nombre y apellido</label>
                    <input id="rma-name" className={input} value={form.name} onChange={set("name")} required autoComplete="name" />
                </div>
                <div>
                    <label className={label} htmlFor="rma-document">DNI o CUIT (el de la factura)</label>
                    <input id="rma-document" className={input} value={form.document} onChange={set("document")} required inputMode="numeric" />
                </div>
                <div>
                    <label className={label} htmlFor="rma-phone">Teléfono / WhatsApp</label>
                    <input id="rma-phone" className={input} value={form.phone} onChange={set("phone")} required type="tel" autoComplete="tel" />
                </div>
                <div className="sm:col-span-2">
                    <label className={label} htmlFor="rma-email">Email</label>
                    <input id="rma-email" className={input} value={form.email} onChange={set("email")} required type="email" autoComplete="email" />
                </div>
            </fieldset>

            <fieldset className="grid grid-cols-1 gap-4 rounded-2xl border border-gray-800 bg-gray-900 p-5 sm:grid-cols-2 sm:p-6">
                <legend className="px-1 text-sm font-semibold text-white">El producto</legend>
                <p className="text-sm text-gray-400 sm:col-span-2">
                    Con el número de pedido o el número de serie lo encontramos solos. Si no los tenés, escribí qué producto es.
                </p>
                <div>
                    <label className={label} htmlFor="rma-order">Número de pedido</label>
                    <input id="rma-order" className={input} value={form.orderRef} onChange={set("orderRef")} placeholder="Ej: A1B2C3" />
                </div>
                <div>
                    <label className={label} htmlFor="rma-serial">Número de serie (S/N)</label>
                    <input id="rma-serial" className={`${input} font-mono`} value={form.serialNumber} onChange={set("serialNumber")} />
                </div>
                <div className="sm:col-span-2">
                    <label className={label} htmlFor="rma-product">Producto</label>
                    <input id="rma-product" className={input} value={form.productName} onChange={set("productName")} placeholder="Ej: SSD Kingston NV2 1TB" />
                </div>
                <div className="sm:col-span-2">
                    <label className={label} htmlFor="rma-issue">¿Qué falla tiene?</label>
                    <textarea
                        id="rma-issue"
                        className={`${input} min-h-32`}
                        value={form.issue}
                        onChange={set("issue")}
                        required
                        minLength={20}
                        placeholder="Contanos qué pasa, desde cuándo y qué probaste (por ejemplo, en otra PC o con otro cable)."
                    />
                </div>
                {/* Trampa para bots: oculto para las personas */}
                <input
                    type="text"
                    name="website"
                    value={form.website}
                    onChange={set("website")}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="hidden"
                />
            </fieldset>

            {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

            <button
                type="submit"
                disabled={sending}
                className="rounded-xl bg-brand px-8 py-3 font-medium text-white hover:opacity-90 disabled:opacity-50 sm:self-start"
            >
                {sending ? "Enviando..." : "Enviar solicitud"}
            </button>
        </form>
    );
}
