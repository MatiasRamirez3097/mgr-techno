"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/components/admin/ui/Field";
import { buttonClass, cardClass, inputClass, textareaClass } from "@/components/admin/ui/styles";

export interface RmaCaseFormDefaults {
    inventoryItemId: string | null;
    orderId: string | null;
    productId: string | null;
    productName: string;
    serialNumber: string;
    customer: { name: string; email: string; phone: string; document: string };
    warning: string | null;
}

/** Alta de un caso desde el panel. Si viene de un serial o un pedido, llega precargado. */
export function RmaCaseForm({ defaults }: { defaults: RmaCaseFormDefaults }) {
    const router = useRouter();
    const linked = Boolean(defaults.inventoryItemId || defaults.orderId);
    const [form, setForm] = useState({
        serialNumber: defaults.serialNumber,
        orderRef: "",
        productName: defaults.productName,
        name: defaults.customer.name,
        document: defaults.customer.document,
        phone: defaults.customer.phone,
        email: defaults.customer.email,
        issue: "",
        accessories: "",
        alreadyReceived: true,
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        setError("");
        try {
            const res = await fetch("/api/admin/rma", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    inventoryItemId: defaults.inventoryItemId,
                    orderId: defaults.orderId,
                    productId: defaults.productId,
                    serialNumber: linked ? "" : form.serialNumber,
                    orderRef: linked ? "" : form.orderRef,
                    productName: form.productName,
                    customer: { name: form.name, document: form.document, phone: form.phone, email: form.email },
                    issue: form.issue,
                    accessories: form.accessories,
                    alreadyReceived: form.alreadyReceived,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No se pudo abrir el caso");
            router.push(`/admin/rma/${data.data.id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo abrir el caso");
            setSaving(false);
        }
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            {defaults.warning && (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
                    {defaults.warning}
                </p>
            )}

            <section className={`${cardClass} grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6`}>
                <h2 className="text-base font-bold text-white sm:col-span-2">Equipo</h2>
                {linked ? (
                    <p className="text-sm text-gray-300 sm:col-span-2">
                        {defaults.productName}
                        {defaults.serialNumber && <span className="font-mono"> · S/N {defaults.serialNumber}</span>}
                    </p>
                ) : (
                    <>
                        <Field label="Serial">
                            <input className={`${inputClass} font-mono`} value={form.serialNumber} onChange={set("serialNumber")} />
                        </Field>
                        <Field label="Pedido (número)">
                            <input className={inputClass} value={form.orderRef} onChange={set("orderRef")} placeholder="Ej: A1B2C3" />
                        </Field>
                        <Field label="Producto (si no se encuentra por serial)" className="sm:col-span-2">
                            <input className={inputClass} value={form.productName} onChange={set("productName")} />
                        </Field>
                    </>
                )}
                <Field label="Falla informada" className="sm:col-span-2">
                    <textarea className={textareaClass} value={form.issue} onChange={set("issue")} required minLength={5} />
                </Field>
                <Field label="Accesorios que deja" className="sm:col-span-2">
                    <input
                        className={inputClass}
                        value={form.accessories}
                        onChange={set("accessories")}
                        placeholder="Ej: caja, cable, fuente"
                    />
                </Field>
                <label className="flex items-center gap-3 sm:col-span-2">
                    <input type="checkbox" checked={form.alreadyReceived} onChange={set("alreadyReceived")} className="h-5 w-5 accent-brand" />
                    <span className="text-sm text-gray-300">El equipo ya está en el local</span>
                </label>
            </section>

            <section className={`${cardClass} grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6`}>
                <h2 className="text-base font-bold text-white sm:col-span-2">Cliente</h2>
                <p className="text-xs text-gray-500 sm:col-span-2">Si queda vacío, se completa con los datos del pedido.</p>
                <Field label="Nombre">
                    <input className={inputClass} value={form.name} onChange={set("name")} />
                </Field>
                <Field label="Documento">
                    <input className={inputClass} value={form.document} onChange={set("document")} />
                </Field>
                <Field label="Teléfono">
                    <input className={inputClass} value={form.phone} onChange={set("phone")} type="tel" />
                </Field>
                <Field label="Email">
                    <input className={inputClass} value={form.email} onChange={set("email")} type="email" />
                </Field>
            </section>

            {error && <p className="text-sm text-red-400">{error}</p>}
            <div>
                <button type="submit" disabled={saving} className={buttonClass.primary}>
                    {saving ? "Abriendo..." : "Abrir caso"}
                </button>
            </div>
        </form>
    );
}
