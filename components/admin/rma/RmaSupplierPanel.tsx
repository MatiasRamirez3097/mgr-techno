"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass, cardClass, inputClass, selectClass } from "@/components/admin/ui/styles";
import { formatMoney, type Currency } from "@/lib/money/money";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import {
    SENDABLE_TO_SUPPLIER,
    SUPPLIER_OUTCOMES,
    SUPPLIER_OUTCOME_LABELS,
    type RmaStatus,
    type SupplierOutcome,
} from "@/lib/rma/rma";
import type { RmaSupplierShipmentDTO } from "@/types/shared/rma";

interface Props {
    rmaId: string;
    status: RmaStatus;
    shipments: RmaSupplierShipmentDTO[];
    customerEmail?: string;
    suppliers: { id: string; name: string; defaultCurrency: Currency }[];
    // Proveedor de la compra de la unidad y su garantía
    claim: {
        supplierId: string | null;
        supplierName: string | null;
        warranty: { months: number; expiresAt: string; active: boolean } | null;
    };
}

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-AR") : "—");

async function post(url: string, body: unknown) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "No se pudo guardar");
}

/** Envío de la unidad al proveedor y registro de lo que devolvió. */
export function RmaSupplierPanel({ rmaId, status, shipments, suppliers, claim, customerEmail = "" }: Props) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [supplierId, setSupplierId] = useState(claim.supplierId ?? "");
    const [reference, setReference] = useState("");
    const [note, setNote] = useState("");
    const [notify, setNotify] = useState(true);
    const [outcome, setOutcome] = useState<SupplierOutcome>("repaired");
    const [newSerial, setNewSerial] = useState("");
    const [credit, setCredit] = useState("");
    // La moneda habitual del proveedor al que se le envió
    const lastShipment = shipments[shipments.length - 1];
    const [creditCurrency, setCreditCurrency] = useState<Currency>(
        suppliers.find((s) => s.id === lastShipment?.supplierId)?.defaultCurrency ?? "ARS",
    );
    const [creditRate, setCreditRate] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const canSend = SENDABLE_TO_SUPPLIER.includes(status);
    const atSupplier = status === "with_supplier";
    if (!canSend && !atSupplier && shipments.length === 0) return null;

    const isClaimSupplier = supplierId && supplierId === claim.supplierId;

    async function openReturnForm() {
        setOpen(true);
        if (creditRate) return;
        const res = await fetch(`/api/admin/exchange-rate?date=${todayInStoreTimeZone()}`).catch(() => null);
        const data: { rate: number | null } = res?.ok ? await res.json() : { rate: null };
        // Sin cotización queda vacío y se carga a mano; si ya se escribió una, no se pisa
        if (data.rate) setCreditRate((prev) => prev || String(data.rate));
    }

    async function run(action: () => Promise<void>) {
        setBusy(true);
        setError("");
        try {
            await action();
            setOpen(false);
            setNote("");
            setReference("");
            setNewSerial("");
            setCredit("");
            router.refresh();
        } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo guardar");
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className={`${cardClass} flex flex-col gap-3 p-4 sm:p-6`}>
            <h2 className="text-base font-bold text-white">Proveedor</h2>

            {shipments.length > 0 && (
                <ul className="flex flex-col gap-2 text-sm">
                    {shipments.map((s) => (
                        <li key={s.id} className="rounded-xl bg-gray-800/60 p-3">
                            <p className="text-white">
                                {s.supplierName} · enviado el {date(s.sentAt)}
                                {s.reference && <span className="text-gray-400"> · {s.reference}</span>}
                            </p>
                            {s.inWarranty !== null && (
                                <p className={`text-xs ${s.inWarranty ? "text-emerald-300" : "text-red-300"}`}>
                                    {s.inWarranty ? "En garantía" : "Garantía vencida"} al enviar (vence {date(s.warrantyExpiresAt)})
                                </p>
                            )}
                            {s.returnedAt ? (
                                <p className="mt-1 text-xs text-gray-300">
                                    Volvió el {date(s.returnedAt)}: {s.outcome ? SUPPLIER_OUTCOME_LABELS[s.outcome] : ""}
                                    {s.newSerialNumber && <span className="font-mono"> · S/N {s.newSerialNumber}</span>}
                                    {s.creditAmount != null && ` · ${formatMoney(s.creditAmount, s.creditCurrency)}`}
                                </p>
                            ) : (
                                <p className="mt-1 text-xs text-amber-300">Pendiente de devolución</p>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            {canSend && !open && (
                <div>
                    <button type="button" className={buttonClass.secondary} onClick={() => setOpen(true)}>
                        Enviar al proveedor
                    </button>
                </div>
            )}
            {atSupplier && !open && (
                <div>
                    <button type="button" className={buttonClass.primary} onClick={openReturnForm}>
                        Registrar devolución del proveedor
                    </button>
                </div>
            )}

            {open && canSend && (
                <form
                    className="flex flex-col gap-3 border-t border-gray-800 pt-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        run(() => post(`/api/admin/rma/${rmaId}/supplier`, { supplierId, reference, note, notifyCustomer: notify }));
                    }}
                >
                    <select className={selectClass} value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                        <option value="">Elegí el proveedor</option>
                        {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                                {s.id === claim.supplierId ? " (el de la compra)" : ""}
                            </option>
                        ))}
                    </select>
                    {isClaimSupplier && claim.warranty && (
                        <p className={`text-sm ${claim.warranty.active ? "text-emerald-300" : "text-red-300"}`}>
                            {claim.warranty.active
                                ? `En garantía con el proveedor hasta el ${date(claim.warranty.expiresAt)}.`
                                : `Ojo: la garantía del proveedor venció el ${date(claim.warranty.expiresAt)}.`}
                        </p>
                    )}
                    {isClaimSupplier && !claim.warranty && (
                        <p className="text-xs text-gray-400">El proveedor no tiene cargada su garantía: no se puede saber si está cubierto.</p>
                    )}
                    {supplierId && claim.supplierId && !isClaimSupplier && (
                        <p className="text-xs text-amber-300">La unidad se compró a {claim.supplierName}.</p>
                    )}
                    {customerEmail && (
                        <label className="flex items-center gap-2 text-sm text-gray-300">
                            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-4 w-4 accent-brand" />
                            Avisar al cliente que está en revisión con el fabricante
                        </label>
                    )}
                    <input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Guía, remito o número de RMA del proveedor" />
                    <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota (opcional)" />
                    <div className="flex gap-2">
                        <button type="submit" disabled={busy || !supplierId} className={buttonClass.primary}>
                            {busy ? "Guardando..." : "Confirmar envío"}
                        </button>
                        <button type="button" className={buttonClass.ghost} onClick={() => setOpen(false)}>
                            Cancelar
                        </button>
                    </div>
                </form>
            )}

            {open && atSupplier && (
                <form
                    className="flex flex-col gap-3 border-t border-gray-800 pt-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        run(() =>
                            post(`/api/admin/rma/${rmaId}/supplier/return`, {
                                outcome,
                                newSerialNumber: newSerial,
                                creditAmount: credit === "" ? null : Number(credit),
                                creditCurrency,
                                creditExchangeRate: creditCurrency === "USD" && creditRate ? Number(creditRate) : null,
                                note,
                            }),
                        );
                    }}
                >
                    <select className={selectClass} value={outcome} onChange={(e) => setOutcome(e.target.value as SupplierOutcome)}>
                        {SUPPLIER_OUTCOMES.map((o) => (
                            <option key={o} value={o}>
                                {SUPPLIER_OUTCOME_LABELS[o]}
                            </option>
                        ))}
                    </select>
                    {outcome === "replaced" && (
                        <input
                            className={`${inputClass} font-mono`}
                            value={newSerial}
                            onChange={(e) => setNewSerial(e.target.value)}
                            placeholder="Serial de la unidad nueva"
                            required
                        />
                    )}
                    {outcome === "credit" && (
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <input
                                className={inputClass}
                                value={credit}
                                onChange={(e) => setCredit(e.target.value)}
                                type="number"
                                min={0}
                                step="0.01"
                                placeholder="Monto de la nota de crédito (opcional)"
                            />
                            <select
                                aria-label="Moneda de la nota de crédito"
                                className={selectClass}
                                value={creditCurrency}
                                onChange={(e) => setCreditCurrency(e.target.value as Currency)}
                            >
                                <option value="ARS">Pesos</option>
                                <option value="USD">Dólares</option>
                            </select>
                            {creditCurrency === "USD" && (
                                <input
                                    aria-label="Cotización del dólar"
                                    className={inputClass}
                                    value={creditRate}
                                    onChange={(e) => setCreditRate(e.target.value)}
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    placeholder="Cotización del dólar"
                                    required={credit !== ""}
                                />
                            )}
                        </div>
                    )}
                    <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota (opcional)" />
                    <p className="text-xs text-gray-400">
                        El caso vuelve a &quot;En revisión&quot; para resolverlo con el cliente.
                        {outcome === "replaced" && " La unidad nueva pasa a ser la del caso; al resolver elegís si va al cliente o a stock."}
                    </p>
                    <div className="flex gap-2">
                        <button type="submit" disabled={busy} className={buttonClass.primary}>
                            {busy ? "Guardando..." : "Registrar"}
                        </button>
                        <button type="button" className={buttonClass.ghost} onClick={() => setOpen(false)}>
                            Cancelar
                        </button>
                    </div>
                </form>
            )}

            {error && <p className="text-sm text-red-400">{error}</p>}
        </section>
    );
}
