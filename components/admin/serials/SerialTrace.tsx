import Link from "next/link";
import { cardClass } from "@/components/admin/ui/styles";
import { getOrderStatusMeta } from "@/components/admin/orders/orderStatusMeta";
import { SERIAL_EVENT_LABELS } from "@/lib/inventory/serial";
import { SerialStatusBadge } from "./SerialStatusBadge";
import { SerialActions } from "./SerialActions";
import type { SerialTraceDTO } from "@/types/shared/serial";
import type { RmaCaseDTO } from "@/types/shared/rma";
import { RmaStatusBadge } from "@/components/admin/rma/RmaStatusBadge";

const date = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
const dateTime = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
const money = (n: number, currency = "ARS") =>
    `${currency === "USD" ? "US$" : "$"}${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
const shortId = (id: string) => `#${id.slice(-6).toUpperCase()}`;

const SOURCE_LABELS: Record<string, string> = { ecommerce: "Tienda online", admin: "Panel" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex justify-between gap-4 py-1.5 text-sm">
            <dt className="text-gray-400">{label}</dt>
            <dd className="min-w-0 text-right text-gray-100">{children}</dd>
        </div>
    );
}

const link = "text-brand hover:underline";

/** Ficha de un serial: producto, compra, venta y línea de tiempo. */
export function SerialTrace({ trace, rmaCases = [] }: { trace: SerialTraceDTO; rmaCases?: RmaCaseDTO[] }) {
    const openRma = rmaCases.find((c) => c.status !== "closed" && c.status !== "cancelled");
    const { product, purchase, order } = trace;

    return (
        <div className="space-y-4">
            <section className={`${cardClass} flex gap-4 p-4 sm:p-6`}>
                {product.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.image} alt="" className="h-20 w-20 shrink-0 rounded-xl bg-white object-contain" />
                )}
                <div className="min-w-0 space-y-1">
                    <p className="font-mono text-lg font-bold text-white break-all">{trace.serialNumber}</p>
                    <p className="text-sm text-gray-300">{product.name}</p>
                    {product.sku && <p className="text-xs text-gray-500">SKU {product.sku}</p>}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        <SerialStatusBadge status={trace.status} />
                        {product.id && (
                            <Link href={`/admin/inventory/serials?productId=${product.id}`} className={`text-xs ${link}`}>
                                Ver todos los seriales del producto
                            </Link>
                        )}
                    </div>
                    {trace.defectDescription && (
                        <p className="text-xs text-red-300">Falla: {trace.defectDescription}</p>
                    )}
                    <div className="flex flex-wrap items-start gap-2 pt-2">
                        <SerialActions id={trace.id} serialNumber={trace.serialNumber} status={trace.status} />
                        {trace.status === "sold" && !openRma && (
                            <Link href={`/admin/rma/new?inventoryItemId=${trace.id}`} className="inline-flex min-h-10 items-center rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 text-sm font-semibold text-amber-200 hover:bg-amber-500/20">
                                Abrir RMA
                            </Link>
                        )}
                    </div>
                </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2">
                <section className={`${cardClass} p-4 sm:p-6`}>
                    <h2 className="mb-2 text-base font-bold text-white">Compra</h2>
                    {purchase ? (
                        <dl>
                            <Row label="Compra">
                                <Link href={`/admin/purchases/${purchase.id}`} className={link}>
                                    {shortId(purchase.id)}
                                </Link>
                            </Row>
                            <Row label="Proveedor">{purchase.supplierName || "—"}</Row>
                            <Row label="Recibida">{date(purchase.receivedAt)}</Row>
                            {purchase.documentNumber && (
                                <Row label={purchase.documentType === "invoice" ? "Factura" : "Comprobante"}>
                                    {purchase.documentNumber}
                                </Row>
                            )}
                            {purchase.unitCost != null && (
                                <Row label="Costo unitario (sin IVA)">
                                    {money(purchase.unitCost)}
                                    {purchase.usdCost && (
                                        <span className="block text-xs text-gray-400">
                                            {money(purchase.usdCost.amount, "USD")}
                                            {purchase.usdCost.exchangeRate && ` a ${money(purchase.usdCost.exchangeRate)}`}
                                            {purchase.usdCost.today && ` · hoy ${money(purchase.usdCost.today)}`}
                                        </span>
                                    )}
                                </Row>
                            )}
                            <Row label="Garantía del proveedor">
                                {purchase.supplierWarranty ? (
                                    <span className={purchase.supplierWarranty.active ? "text-emerald-300" : "text-red-300"}>
                                        {purchase.supplierWarranty.active
                                            ? `Vigente hasta el ${date(purchase.supplierWarranty.expiresAt)}`
                                            : `Vencida el ${date(purchase.supplierWarranty.expiresAt)}`}
                                        <span className="block text-xs text-gray-500">
                                            {purchase.supplierWarranty.months} meses
                                            {purchase.supplierWarranty.source === "item" ? " (de la compra)" : " (del proveedor)"}
                                        </span>
                                    </span>
                                ) : purchase.supplierId ? (
                                    <Link href={`/admin/suppliers/${purchase.supplierId}`} className="text-xs text-amber-300 hover:underline">
                                        Cargar la garantía del proveedor
                                    </Link>
                                ) : (
                                    "—"
                                )}
                            </Row>
                        </dl>
                    ) : (
                        <p className="text-sm text-gray-400">
                            Sin compra asociada (ingresó el {date(trace.receivedAt)}).
                        </p>
                    )}
                </section>

                <section className={`${cardClass} p-4 sm:p-6`}>
                    <h2 className="mb-2 text-base font-bold text-white">Venta</h2>
                    {order ? (
                        <dl>
                            <Row label="Pedido">
                                <Link href={`/admin/orders/${order.id}`} className={link}>
                                    {shortId(order.id)}
                                </Link>{" "}
                                <span
                                    className={`ml-1 rounded-full border px-2 py-0.5 text-xs ${getOrderStatusMeta(order.status).color}`}
                                >
                                    {getOrderStatusMeta(order.status).label}
                                </span>
                            </Row>
                            <Row label="Fecha">{date(order.createdAt)}</Row>
                            <Row label="Canal">{SOURCE_LABELS[order.source] ?? order.source}</Row>
                            <Row label="Cliente">
                                {order.customerId ? (
                                    <Link href={`/admin/customers/${order.customerId}`} className={link}>
                                        {order.customerName}
                                    </Link>
                                ) : (
                                    order.customerName
                                )}
                            </Row>
                            {order.customerDocument && <Row label="Documento">{order.customerDocument}</Row>}
                            {order.customerEmail && <Row label="Email">{order.customerEmail}</Row>}
                            {order.customerPhone && <Row label="Teléfono">{order.customerPhone}</Row>}
                            {trace.warranty && (
                                <Row label="Garantía">
                                    <span className={trace.warranty.active ? "text-emerald-300" : "text-red-300"}>
                                        {trace.warranty.active
                                            ? `Vigente hasta el ${date(trace.warranty.expiresAt)} (${trace.warranty.daysLeft} días)`
                                            : `Vencida el ${date(trace.warranty.expiresAt)}`}
                                    </span>
                                    <span className="block text-xs text-gray-500">
                                        {trace.warranty.months} meses
                                        {trace.warranty.source === "default" ? " (por defecto)" : " (del producto)"}
                                    </span>
                                </Row>
                            )}
                            {order.invoices.map((v) => (
                                <Row key={v.number} label="Comprobante">
                                    {v.url ? (
                                        <a href={v.url} target="_blank" rel="noreferrer" className={link}>
                                            {v.number}
                                        </a>
                                    ) : (
                                        v.number
                                    )}
                                </Row>
                            ))}
                        </dl>
                    ) : (
                        <p className="text-sm text-gray-400">
                            {trace.status === "sold" ? "Vendido, pero sin pedido asociado." : "Todavía no se vendió."}
                        </p>
                    )}
                </section>
            </div>

            {rmaCases.length > 0 && (
                <section className={`${cardClass} p-4 sm:p-6`}>
                    <h2 className="mb-2 text-base font-bold text-white">Garantías</h2>
                    <ul className="divide-y divide-gray-800">
                        {rmaCases.map((c) => (
                            <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                                <Link href={`/admin/rma/${c.id}`} className={link}>
                                    <span className="font-mono">{c.number}</span>
                                </Link>
                                <span className="truncate text-gray-400">{date(c.createdAt)}</span>
                                <RmaStatusBadge status={c.status} />
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <section className={`${cardClass} p-4 sm:p-6`}>
                <h2 className="mb-3 text-base font-bold text-white">Historial</h2>
                {trace.events.length === 0 ? (
                    <p className="text-sm text-gray-400">
                        Sin movimientos registrados. Los seriales cargados antes del historial se completan con
                        &quot;Preparar seriales&quot;.
                    </p>
                ) : (
                    <ol className="relative ml-2 space-y-4 border-l border-gray-800 pl-5">
                        {trace.events.map((e) => (
                            <li key={e.id} className="relative">
                                <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand" />
                                <p className="text-sm font-medium text-white">
                                    {SERIAL_EVENT_LABELS[e.type] ?? e.type}
                                    {e.orderId && (
                                        <>
                                            {" "}
                                            <Link href={`/admin/orders/${e.orderId}`} className={link}>
                                                {shortId(e.orderId)}
                                            </Link>
                                        </>
                                    )}
                                    {e.rmaId && (
                                        <>
                                            {" "}
                                            <Link href={`/admin/rma/${e.rmaId}`} className={link}>
                                                ver caso
                                            </Link>
                                        </>
                                    )}
                                    {e.purchaseId && (
                                        <>
                                            {" "}
                                            <Link href={`/admin/purchases/${e.purchaseId}`} className={link}>
                                                compra {shortId(e.purchaseId)}
                                            </Link>
                                        </>
                                    )}
                                </p>
                                <p className="text-xs text-gray-400">
                                    {e.reconstructed ? `${date(e.at)} (aprox., reconstruido)` : dateTime(e.at)}
                                    {e.actor && ` · ${e.actor}`}
                                </p>
                                {e.note && <p className="mt-0.5 text-xs text-gray-300">{e.note}</p>}
                            </li>
                        ))}
                    </ol>
                )}
            </section>
        </div>
    );
}
