"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass, cardClass, compactInputClass, inputClass, labelClass } from "@/components/admin/ui/styles";
import type { AndreaniLabelDraft, AndreaniLabelInput } from "@/types/shared/andreaniLabel";
import type { ShippingLabelDTO } from "@/types/shared/order";

interface Props {
    orderId: string;
    label: ShippingLabelDTO | null;
    // null cuando ya hay etiqueta
    draft: AndreaniLabelDraft | null;
    // Sin pago confirmado no se genera (mismo criterio que para avanzar el estado)
    paymentBlocked: boolean;
    // Sucursal elegida por el cliente (Andreani a sucursal)
    branchName?: string;
}

const PACKAGE_FIELDS: { key: keyof AndreaniLabelInput["package"]; label: string; step: string }[] = [
    { key: "kilos", label: "Peso (kg)", step: "0.01" },
    { key: "largo", label: "Largo (cm)", step: "1" },
    { key: "ancho", label: "Ancho (cm)", step: "1" },
    { key: "alto", label: "Alto (cm)", step: "1" },
];

const ADDRESS_FIELDS: { key: keyof AndreaniLabelInput["address"]; label: string; className?: string }[] = [
    { key: "street", label: "Calle", className: "sm:col-span-2" },
    { key: "number", label: "Número" },
    { key: "extra", label: "Piso / depto / observaciones" },
    { key: "city", label: "Localidad" },
    { key: "postcode", label: "Código postal" },
    { key: "region", label: "Provincia", className: "sm:col-span-2" },
];

const RECIPIENT_FIELDS: { key: keyof AndreaniLabelInput["recipient"]; label: string; className?: string }[] = [
    { key: "fullName", label: "Nombre completo", className: "sm:col-span-2" },
    { key: "documentType", label: "Tipo de documento" },
    { key: "documentNumber", label: "Número de documento" },
    { key: "email", label: "Email" },
    { key: "phone", label: "Teléfono" },
];

const formatDate = (iso: string) =>
    new Intl.DateTimeFormat("es-AR", {
        timeZone: "America/Argentina/Buenos_Aires",
        dateStyle: "short",
        timeStyle: "short",
    }).format(new Date(iso));

/** Etiqueta de Andreani: el bulto se precarga sumando los productos y el admin lo ajusta antes de generar. */
export function AndreaniLabelSection({ orderId, label, draft, paymentBlocked, branchName }: Props) {
    if (label?.manual) return <ManualLabel orderId={orderId} label={label} />;
    if (label) return <GeneratedLabel orderId={orderId} label={label} />;
    if (!draft) return null;
    return (
        <div className="flex flex-col gap-4">
            <LabelForm orderId={orderId} draft={draft} paymentBlocked={paymentBlocked} branchName={branchName} />
            <MarkManualLabel orderId={orderId} />
        </div>
    );
}

const manualLabelUrl = (orderId: string) => `/api/admin/orders/${orderId}/andreani-label/manual`;

/** Etiqueta hecha por fuera del sistema (por ejemplo, en la web de Andreani): sólo se marca. */
function MarkManualLabel({ orderId }: { orderId: string }) {
    const router = useRouter();
    const [shipmentNumber, setShipmentNumber] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setError("");
        try {
            const res = await fetch(manualLabelUrl(orderId), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ shipmentNumber }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No se pudo marcar la etiqueta");
            router.refresh();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "No se pudo marcar la etiqueta");
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className={`${cardClass} flex flex-col gap-3 p-4 sm:p-6`}>
            <div>
                <h3 className="text-sm font-semibold text-gray-200">¿Ya la hiciste por fuera del sistema?</h3>
                <p className="mt-1 text-sm text-gray-400">
                    Marcala como hecha para que no se genere otra. No da de alta nada en Andreani. Si cargás el número
                    de envío y el pedido no tiene código de seguimiento, se usa como código.
                </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1">
                    <span className="text-xs text-gray-400">Número de envío (opcional)</span>
                    <input
                        value={shipmentNumber}
                        onChange={(e) => setShipmentNumber(e.target.value)}
                        className={compactInputClass}
                    />
                </label>
                <button type="submit" disabled={saving} className={buttonClass.secondary}>
                    {saving ? "Marcando..." : "Marcar etiqueta como hecha"}
                </button>
            </div>
            {error && <p className="text-sm text-red-400">{error}</p>}
        </form>
    );
}

function ManualLabel({ orderId, label }: { orderId: string; label: ShippingLabelDTO }) {
    const router = useRouter();
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const unmark = async () => {
        if (!confirm("¿Desmarcar la etiqueta? Vas a poder generarla desde acá.")) return;
        setSaving(true);
        setError("");
        try {
            const res = await fetch(manualLabelUrl(orderId), { method: "DELETE" });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No se pudo desmarcar la etiqueta");
            router.refresh();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "No se pudo desmarcar la etiqueta");
            setSaving(false);
        }
    };

    return (
        <section className={`${cardClass} p-4 sm:p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="text-base font-bold text-white">Etiqueta de Andreani</h2>
                    {label.shipmentNumber && (
                        <p className="mt-1 font-mono text-white break-all">{label.shipmentNumber}</p>
                    )}
                    <p className="mt-1 text-sm text-gray-400">
                        Hecha por fuera del sistema · marcada el {formatDate(label.createdAt)}
                        {label.shipmentNumber ? "" : " · sin número de envío"}
                    </p>
                </div>
                <button type="button" onClick={unmark} disabled={saving} className={buttonClass.secondary}>
                    {saving ? "Desmarcando..." : "Desmarcar"}
                </button>
            </div>
            {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        </section>
    );
}

function GeneratedLabel({ orderId, label }: { orderId: string; label: ShippingLabelDTO }) {
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState("");

    const download = async () => {
        setDownloading(true);
        setError("");
        try {
            const res = await fetch(`/api/admin/orders/${orderId}/andreani-label`);
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || "No se pudo descargar la etiqueta");
            }
            const url = URL.createObjectURL(await res.blob());
            const a = document.createElement("a");
            a.href = url;
            a.download = `etiqueta-andreani-${label.shipmentNumber}.pdf`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : "No se pudo descargar la etiqueta");
        } finally {
            setDownloading(false);
        }
    };

    const { kilos, largo, ancho, alto } = label.package;
    return (
        <section className={`${cardClass} p-4 sm:p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="text-base font-bold text-white">Etiqueta de Andreani</h2>
                    <p className="mt-1 font-mono text-white break-all">{label.shipmentNumber}</p>
                    <p className="mt-1 text-sm text-gray-400">
                        Generada el {formatDate(label.createdAt)}
                        {label.status ? ` · ${label.status}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-gray-400">
                        Bulto: {kilos} kg · {largo}×{ancho}×{alto} cm · declarado $
                        {label.declaredValue.toLocaleString("es-AR")}
                        {label.destinationType === "branch" ? ` · a sucursal ${label.branchId}` : " · a domicilio"}
                    </p>
                </div>
                <button type="button" onClick={download} disabled={downloading} className={buttonClass.primary}>
                    {downloading ? "Descargando..." : "Descargar etiqueta (PDF)"}
                </button>
            </div>
            {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        </section>
    );
}

function LabelForm({
    orderId,
    draft,
    paymentBlocked,
    branchName,
}: {
    orderId: string;
    draft: AndreaniLabelDraft;
    paymentBlocked: boolean;
    branchName?: string;
}) {
    const router = useRouter();
    const [form, setForm] = useState<AndreaniLabelInput>({
        package: draft.package,
        declaredValue: draft.declaredValue,
        destinationType: draft.destinationType,
        branchId: draft.branchId,
        address: draft.address,
        recipient: draft.recipient,
    });
    const [showDetails, setShowDetails] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const setPackage = (key: keyof AndreaniLabelInput["package"], value: string) =>
        setForm((f) => ({ ...f, package: { ...f.package, [key]: Number(value) } }));
    const setAddress = (key: keyof AndreaniLabelInput["address"], value: string) =>
        setForm((f) => ({ ...f, address: { ...f.address, [key]: value } }));
    const setRecipient = (key: keyof AndreaniLabelInput["recipient"], value: string) =>
        setForm((f) => ({ ...f, recipient: { ...f.recipient, [key]: value } }));

    const resetPackage = () => setForm((f) => ({ ...f, package: draft.package }));
    const packageChanged = JSON.stringify(form.package) !== JSON.stringify(draft.package);
    const volumeLitres = (form.package.largo * form.package.ancho * form.package.alto) / 1000;
    const blocked = paymentBlocked || draft.missingConfig.length > 0;

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!confirm("¿Generar la etiqueta en Andreani? Se da de alta el envío con estos datos.")) return;
        setSaving(true);
        setError("");
        try {
            const res = await fetch(`/api/admin/orders/${orderId}/andreani-label`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No se pudo generar la etiqueta");
            router.refresh();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "No se pudo generar la etiqueta");
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className={`${cardClass} flex flex-col gap-5 p-4 sm:p-6`}>
            <div>
                <h2 className="text-base font-bold text-white">Etiqueta de Andreani</h2>
                <p className="mt-1 text-sm text-gray-400">
                    Un solo bulto, precargado con el peso total y una caja donde entran los productos apilados.
                    Ajustalo si vas a usar otra caja.
                </p>
            </div>

            {draft.missingConfig.length > 0 && (
                <p className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-sm text-amber-300">
                    Falta configurar: {draft.missingConfig.join(", ")}.{" "}
                    <Link href="/admin/settings" className="underline">
                        Ir a configuración
                    </Link>
                </p>
            )}
            {paymentBlocked && (
                <p className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-sm text-amber-300">
                    El pago no está confirmado: registralo antes de generar la etiqueta.
                </p>
            )}

            <fieldset className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-sm font-semibold text-gray-200">Bulto</legend>
                    {packageChanged && (
                        <button type="button" onClick={resetPackage} className="text-xs text-brand hover:underline">
                            Volver al sugerido
                        </button>
                    )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {PACKAGE_FIELDS.map(({ key, label, step }) => (
                        <label key={key} className="flex flex-col gap-1">
                            <span className="text-xs text-gray-400">{label}</span>
                            <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step={step}
                                required
                                value={Number.isFinite(form.package[key]) ? form.package[key] : ""}
                                onChange={(e) => setPackage(key, e.target.value)}
                                className={compactInputClass}
                            />
                        </label>
                    ))}
                </div>
                <p className="text-xs text-gray-500">
                    Volumen: {volumeLitres.toLocaleString("es-AR", { maximumFractionDigits: 1 })} litros
                    {draft.incompleteUnits > 0 &&
                        ` · ⚠️ ${draft.incompleteUnits} unidad(es) sin peso o medidas cargados: revisá el bulto.`}
                </p>
                <label className="flex flex-col gap-1 sm:max-w-xs">
                    <span className="text-xs text-gray-400">Valor declarado ($, con IVA)</span>
                    <input
                        type="number"
                        min="0"
                        step="1"
                        required
                        value={Number.isFinite(form.declaredValue) ? form.declaredValue : ""}
                        onChange={(e) => setForm((f) => ({ ...f, declaredValue: Number(e.target.value) }))}
                        className={compactInputClass}
                    />
                </label>
            </fieldset>

            <fieldset className="flex flex-col gap-3">
                <legend className="text-sm font-semibold text-gray-200">Destino</legend>
                <div className="flex flex-wrap gap-4 text-sm text-gray-300">
                    {(
                        [
                            ["home", "A domicilio"],
                            ["branch", "A sucursal"],
                        ] as const
                    ).map(([value, text]) => (
                        <label key={value} className="flex items-center gap-2">
                            <input
                                type="radio"
                                name="destinationType"
                                checked={form.destinationType === value}
                                onChange={() => setForm((f) => ({ ...f, destinationType: value }))}
                                className="accent-brand"
                            />
                            {text}
                        </label>
                    ))}
                </div>

                {form.destinationType === "branch" ? (
                    <label className="flex flex-col gap-1 sm:max-w-xs">
                        <span className={labelClass}>Id de la sucursal de Andreani</span>
                        <input
                            value={form.branchId}
                            onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))}
                            className={inputClass}
                        />
                        {branchName && <span className="text-xs text-gray-500">Elegida por el cliente: {branchName}</span>}
                    </label>
                ) : (
                    <div className="grid gap-3 sm:grid-cols-4">
                        {ADDRESS_FIELDS.map(({ key, label, className }) => (
                            <label key={key} className={`flex flex-col gap-1 ${className || ""}`}>
                                <span className="text-xs text-gray-400">{label}</span>
                                <input
                                    value={form.address[key]}
                                    onChange={(e) => setAddress(key, e.target.value)}
                                    className={compactInputClass}
                                />
                            </label>
                        ))}
                    </div>
                )}
            </fieldset>

            <fieldset className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-sm font-semibold text-gray-200">Destinatario</legend>
                    <button
                        type="button"
                        onClick={() => setShowDetails((v) => !v)}
                        aria-expanded={showDetails}
                        className="text-xs text-brand hover:underline"
                    >
                        {showDetails ? "Ocultar" : "Editar"}
                    </button>
                </div>
                {showDetails ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                        {RECIPIENT_FIELDS.map(({ key, label, className }) => (
                            <label key={key} className={`flex flex-col gap-1 ${className || ""}`}>
                                <span className="text-xs text-gray-400">{label}</span>
                                <input
                                    value={form.recipient[key]}
                                    onChange={(e) => setRecipient(key, e.target.value)}
                                    className={compactInputClass}
                                />
                            </label>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-gray-400">
                        {form.recipient.fullName || "Sin nombre"} · {form.recipient.documentType}{" "}
                        {form.recipient.documentNumber || "sin documento"} · {form.recipient.phone || "sin teléfono"}
                    </p>
                )}
            </fieldset>

            {error && <p className="text-sm text-red-400">{error}</p>}

            <div>
                <button type="submit" disabled={saving || blocked} className={buttonClass.primary}>
                    {saving ? "Generando en Andreani..." : "Generar etiqueta"}
                </button>
            </div>
        </form>
    );
}
