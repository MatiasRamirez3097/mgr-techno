"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ORDER_STATUSES } from "@/constants/status";
import { StatusControl } from "@/components/admin/ui/StatusControl";
import { buttonClass, inputClass } from "@/components/admin/ui/styles";
import { isTrackableShippingMethod } from "@/lib/shipping/tracking";
import {
    DESTRUCTIVE_STATUSES,
    EMAIL_STATUSES,
    NEXT_STEP_LABEL,
    PAYMENT_REQUIRED_STATUSES,
    getNextOrderStatuses,
    getOrderStatusMeta,
} from "./orderStatusMeta";

interface Props {
    orderId: string;
    currentStatus: string;
    shippingMethod?: string;
    // Pago sin confirmar y sin pagos en efectivo: el servidor bloquea los estados de avance
    paymentBlocked: boolean;
    // Abre el formulario de "Enviado" al cargar (viene del botón del listado)
    openShipForm?: boolean;
    className?: string;
}

interface SaveOrderExtras {
    // Código de seguimiento ("" lo borra)
    trackingCode?: string;
    // Reenvía el email de "enviado" (al cargar el código después)
    notifyCustomer?: boolean;
}

/** Guarda el cambio de estado de una orden; devuelve el error del servidor si lo rechaza. */
export async function saveOrderStatus(orderId: string, status: string | undefined, extras: SaveOrderExtras = {}) {
    const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, ...extras }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "No se pudo cambiar el estado");
}

/** Mensaje de confirmación para los cambios con consecuencias (stock, email al cliente). */
export function confirmOrderStatus(status: string): string | null {
    if (!DESTRUCTIVE_STATUSES.includes(status) && !EMAIL_STATUSES.includes(status)) return null;
    const lines = [`¿Cambiar el estado a "${getOrderStatusMeta(status).label}"?`];
    if (status === "cancelled") lines.push("Se devuelve el stock (o se revierte la asignación de inventario).");
    if (EMAIL_STATUSES.includes(status)) lines.push("Se le envía un email al cliente.");
    return lines.join("\n\n");
}

/** Estado de una orden: siguiente paso habitual según el envío y "Otro estado" para el resto. */
export function OrderStatusControl({
    orderId,
    currentStatus,
    shippingMethod,
    paymentBlocked,
    openShipForm = false,
    className,
}: Props) {
    const router = useRouter();
    const isBlocked = (s: string) => paymentBlocked && PAYMENT_REQUIRED_STATUSES.includes(s);
    const blockedNext = getNextOrderStatuses(currentStatus, shippingMethod).some(isBlocked);
    const [shipFormOpen, setShipFormOpen] = useState(
        openShipForm && currentStatus !== "shipped" && !isBlocked("shipped"),
    );

    return (
        <StatusControl
            className={className}
            status={currentStatus}
            meta={getOrderStatusMeta}
            options={ORDER_STATUSES}
            isBlocked={isBlocked}
            nextSteps={(s) =>
                getNextOrderStatuses(s, shippingMethod).map((next) => ({
                    key: next,
                    status: next,
                    label: NEXT_STEP_LABEL[next] || getOrderStatusMeta(next).label,
                    title: isBlocked(next) ? "Requiere el pago confirmado" : undefined,
                }))
            }
            confirmFor={confirmOrderStatus}
            interceptChange={(s) => {
                if (s !== "shipped") return false;
                setShipFormOpen(true);
                return true;
            }}
            onChange={async (s) => {
                await saveOrderStatus(orderId, s);
                router.refresh();
            }}
            notice={
                <>
                    {blockedNext && (
                        <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs text-amber-300">
                            ⚠️ El pago no está confirmado: para avanzar (en proceso, listo, enviado o completado)
                            primero registrá el pago en la pestaña &ldquo;Pagos&rdquo;.
                        </p>
                    )}
                    {shipFormOpen && (
                        <ShipOrderForm
                            orderId={orderId}
                            shippingMethod={shippingMethod}
                            onCancel={() => setShipFormOpen(false)}
                            onDone={() => {
                                setShipFormOpen(false);
                                router.replace(`/admin/orders/${orderId}`);
                                router.refresh();
                            }}
                        />
                    )}
                </>
            }
        />
    );
}

/** Paso a "Enviado" con el código de seguimiento (opcional). */
function ShipOrderForm({
    orderId,
    shippingMethod,
    onCancel,
    onDone,
}: {
    orderId: string;
    shippingMethod?: string;
    onCancel: () => void;
    onDone: () => void;
}) {
    const [code, setCode] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const trackable = isTrackableShippingMethod(shippingMethod);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setError("");
        try {
            await saveOrderStatus(orderId, "shipped", { trackingCode: code });
            onDone();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "No se pudo marcar como enviado");
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-3 border-t border-gray-800 pt-3">
            <label className="flex flex-col gap-1.5">
                <span className="text-sm text-gray-200">Código de seguimiento (opcional)</span>
                <input
                    autoFocus
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Ej: 360000123456789"
                    autoComplete="off"
                    className={`${inputClass} font-mono sm:max-w-sm`}
                />
                <span className="text-xs text-gray-500">
                    {trackable
                        ? "Si lo cargás, el email al cliente incluye un botón para seguir el envío en la web del correo."
                        : "Este envío no tiene seguimiento web: el código aparece en el email, sin botón."}{" "}
                    También se puede cargar después.
                </span>
            </label>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1">
                <button type="submit" disabled={saving} className={buttonClass.primary}>
                    {saving ? "Guardando..." : "Marcar enviado y avisar al cliente"}
                </button>
                <button type="button" onClick={onCancel} disabled={saving} className={buttonClass.secondary}>
                    Cancelar
                </button>
            </div>
        </form>
    );
}
