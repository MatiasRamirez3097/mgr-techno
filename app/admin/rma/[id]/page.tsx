import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";
import { RmaActions } from "@/components/admin/rma/RmaActions";
import { RmaStatusBadge } from "@/components/admin/rma/RmaStatusBadge";
import { RmaReplacement } from "@/components/admin/rma/RmaReplacement";
import { RmaSupplierPanel } from "@/components/admin/rma/RmaSupplierPanel";
import { getSupplierClaimInfo } from "@/services/rma/supplierRma";
import { getSuppliers } from "@/services/suppliers/getSuppliers";

// Estados en los que se puede generar el pedido de reemplazo (ver createRmaReplacement)
const REPLACEABLE = ["open", "received", "diagnosing", "with_supplier", "resolved"];
import { RMA_RESOLUTION_LABELS, RMA_STATUS_META, RMA_UNIT_DESTINATION_LABELS } from "@/lib/rma/rma";
import { getRmaCase } from "@/services/rma/updateRmaCase";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Caso de RMA" };

const date = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
const dateTime = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const link = "text-brand hover:underline";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex justify-between gap-4 py-1.5 text-sm">
            <dt className="text-gray-400">{label}</dt>
            <dd className="min-w-0 text-right text-gray-100 break-words">{children}</dd>
        </div>
    );
}

export default async function RmaCasePage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const rma = await getRmaCase(id);
    if (!rma) notFound();
    const [claim, suppliers] = await Promise.all([getSupplierClaimInfo(rma), getSuppliers()]);

    const warranty =
        rma.inWarranty === null ? (
            <span className="text-gray-400">Sin pedido: a verificar</span>
        ) : rma.inWarranty ? (
            <span className="text-emerald-300">Vigente al abrir (vence {date(rma.warrantyExpiresAt)})</span>
        ) : (
            <span className="text-red-300">Vencida el {date(rma.warrantyExpiresAt)}</span>
        );

    return (
        <div className="max-w-5xl">
            <AdminPageHeader
                back={{ href: "/admin/rma", label: "Garantías" }}
                title={
                    <span className="flex flex-wrap items-center gap-3">
                        <span className="font-mono">{rma.number}</span>
                        <RmaStatusBadge status={rma.status} />
                    </span>
                }
                description={`${rma.productName} · abierto hace ${rma.ageDays} ${rma.ageDays === 1 ? "día" : "días"}${rma.origin === "store" ? " · pedido desde la tienda" : ""}`}
                actions={
                    <a href={`/api/admin/rma/${rma.id}/pdf`} target="_blank" rel="noreferrer" className={buttonClass.secondary}>
                        Comprobante de ingreso
                    </a>
                }
            />

            <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
                <div className="flex flex-col gap-4">
                    <section className={`${cardClass} p-4 sm:p-6`}>
                        <h2 className="mb-2 text-base font-bold text-white">Equipo</h2>
                        <dl>
                            <Row label="Producto">{rma.productName}</Row>
                            {rma.serialNumber && (
                                <Row label="Serial">
                                    {rma.inventoryItemId ? (
                                        <Link href={`/admin/inventory/serials?id=${rma.inventoryItemId}`} className={`${link} font-mono`}>
                                            {rma.serialNumber}
                                        </Link>
                                    ) : (
                                        <span className="font-mono">{rma.serialNumber} (no cargado en el sistema)</span>
                                    )}
                                </Row>
                            )}
                            {rma.orderId && (
                                <Row label="Pedido">
                                    <Link href={`/admin/orders/${rma.orderId}`} className={link}>
                                        #{rma.orderId.slice(-6).toUpperCase()}
                                    </Link>
                                </Row>
                            )}
                            <Row label="Garantía">{warranty}</Row>
                            <Row label="Accesorios">{rma.accessories || "—"}</Row>
                        </dl>
                        <p className="mt-3 whitespace-pre-line rounded-xl bg-gray-800/60 p-3 text-sm text-gray-200">{rma.issue}</p>
                    </section>

                    <section className={`${cardClass} p-4 sm:p-6`}>
                        <h2 className="mb-2 text-base font-bold text-white">Cliente</h2>
                        <dl>
                            <Row label="Nombre">
                                {rma.customer.customerId ? (
                                    <Link href={`/admin/customers/${rma.customer.customerId}`} className={link}>
                                        {rma.customer.name}
                                    </Link>
                                ) : (
                                    rma.customer.name
                                )}
                            </Row>
                            {rma.customer.document && <Row label="Documento">{rma.customer.document}</Row>}
                            {rma.customer.phone && <Row label="Teléfono">{rma.customer.phone}</Row>}
                            {rma.customer.email && <Row label="Email">{rma.customer.email}</Row>}
                        </dl>
                    </section>

                    {rma.resolution && (
                        <section className={`${cardClass} p-4 sm:p-6`}>
                            <h2 className="mb-2 text-base font-bold text-white">Resolución</h2>
                            <dl>
                                <Row label="Resultado">{RMA_RESOLUTION_LABELS[rma.resolution]}</Row>
                                {rma.unitDestination && rma.inventoryItemId && (
                                    <Row label="La unidad">{RMA_UNIT_DESTINATION_LABELS[rma.unitDestination]}</Row>
                                )}
                                <Row label="Fecha">{date(rma.resolvedAt)}</Row>
                            </dl>
                            {rma.resolutionNote && <p className="mt-2 text-sm text-gray-300">{rma.resolutionNote}</p>}
                        </section>
                    )}

                    <section className={`${cardClass} p-4 sm:p-6`}>
                        <h2 className="mb-3 text-base font-bold text-white">Historial</h2>
                        <ol className="relative ml-2 space-y-4 border-l border-gray-800 pl-5">
                            {[...rma.events].reverse().map((e) => (
                                <li key={e.id} className="relative">
                                    <span
                                        className={`absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ${e.type === "status" ? "bg-brand" : "bg-gray-500"}`}
                                    />
                                    <p className="text-sm font-medium text-white">
                                        {e.type === "status" && e.status ? RMA_STATUS_META[e.status].label : "Nota"}
                                        {e.public && <span className="ml-2 text-xs font-normal text-sky-300">visible para el cliente</span>}
                                    </p>
                                    <p className="text-xs text-gray-400">
                                        {dateTime(e.at)}
                                        {e.actor && ` · ${e.actor}`}
                                    </p>
                                    {e.text && <p className="mt-0.5 whitespace-pre-line text-sm text-gray-300">{e.text}</p>}
                                </li>
                            ))}
                        </ol>
                    </section>
                </div>

                <div className="flex flex-col gap-4">
                    <RmaActions
                        id={rma.id}
                        status={rma.status}
                        hasUnit={Boolean(rma.inventoryItemId)}
                        customerEmail={rma.customer.email}
                    />
                    <RmaSupplierPanel
                        rmaId={rma.id}
                        status={rma.status}
                        shipments={rma.supplierShipments}
                        customerEmail={rma.customer.email}
                        suppliers={suppliers.map((s) => ({
                            id: s.id,
                            name: s.name,
                            defaultCurrency: s.defaultCurrency,
                        }))}
                        claim={{
                            supplierId: claim.supplierId,
                            supplierName: claim.supplierName,
                            warranty: claim.warranty
                                ? { ...claim.warranty, expiresAt: claim.warranty.expiresAt.toISOString() }
                                : null,
                        }}
                    />
                    {(rma.replacementOrderId || REPLACEABLE.includes(rma.status)) && (
                        <RmaReplacement
                            rmaId={rma.id}
                            productName={rma.productName}
                            hasProduct={Boolean(rma.productId)}
                            replacementOrderId={rma.replacementOrderId}
                            canReplace={Boolean(rma.orderId)}
                            reason={rma.orderId ? null : "Para generar un reemplazo, el caso tiene que estar vinculado al pedido original."}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}
