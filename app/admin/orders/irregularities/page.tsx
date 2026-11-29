import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { cardClass } from "@/components/admin/ui/styles";
import { getOrderStatusMeta } from "@/components/admin/orders/orderStatusMeta";
import { getOrderIrregularities } from "@/services/orders/getOrderIrregularities";
import { ORDER_ISSUE_META, PRODUCT_ISSUE_META } from "@/lib/orders/irregularities";
import type {
    IrregularitySeverity,
    OrderIssueKind,
    ProductIssueKind,
} from "@/types/shared/orderIrregularities";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Irregularidades" };

const ORDER_KINDS = Object.keys(ORDER_ISSUE_META) as OrderIssueKind[];
const PRODUCT_KINDS = Object.keys(PRODUCT_ISSUE_META) as ProductIssueKind[];

const SEVERITY_LABEL: Record<IrregularitySeverity, string> = { high: "Grave", medium: "Revisar", low: "Leve" };
const SEVERITY_DOT: Record<IrregularitySeverity, string> = {
    high: "bg-red-400",
    medium: "bg-amber-400",
    low: "bg-gray-400",
};
const SEVERITY_TEXT: Record<IrregularitySeverity, string> = {
    high: "text-red-300",
    medium: "text-amber-300",
    low: "text-gray-300",
};

const money = (n: number) => `$${Math.round(n).toLocaleString("es-AR")}`;
const shortId = (id: string) => id.slice(-6).toUpperCase();
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit" });

interface Props {
    searchParams: Promise<{ kind?: string }>;
}

export default async function OrderIrregularitiesPage({ searchParams }: Props) {
    const params = await searchParams;
    const report = await getOrderIrregularities();
    const { countsByKind } = report;

    const orderKind = ORDER_KINDS.find((k) => k === params.kind) ?? null;
    const productKind = PRODUCT_KINDS.find((k) => k === params.kind) ?? null;
    const filtered = Boolean(orderKind || productKind);

    const orders = orderKind ? report.orders.filter((o) => o.issues.some((i) => i.kind === orderKind)) : report.orders;
    const products = productKind
        ? report.products.filter((p) => p.issues.some((i) => i.kind === productKind))
        : report.products;
    const showOrders = !productKind;
    const showProducts = !orderKind;

    const bySeverity = (s: IrregularitySeverity) => report.orders.filter((o) => o.issues[0].severity === s).length;

    const chip = (active: boolean) =>
        `inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
            active
                ? "border-brand bg-brand/15 text-white"
                : "border-gray-700 bg-gray-900 text-gray-300 hover:border-gray-500 hover:text-white"
        }`;
    const href = (kind: string | null) => `/admin/orders/irregularities${kind ? `?kind=${kind}` : ""}`;

    const visibleOrderKinds = ORDER_KINDS.filter((k) => countsByKind[k]);
    const visibleProductKinds = PRODUCT_KINDS.filter((k) => countsByKind[k]);
    const hint = orderKind ? ORDER_ISSUE_META[orderKind].hint : productKind ? PRODUCT_ISSUE_META[productKind].hint : null;

    return (
        <div className="max-w-5xl">
            <AdminPageHeader
                title="Irregularidades"
                description="Pedidos y stock que no cierran: inventario sin asignar, stock tomado por pedidos cerrados, cobros que no coinciden y pedidos trabados. Se calcula al abrir la página."
            />

            <div className="mb-6 grid gap-3 sm:grid-cols-4">
                {(["high", "medium", "low"] as IrregularitySeverity[]).map((s) => (
                    <div key={s} className={`${cardClass} p-4`}>
                        <p className="flex items-center gap-2 text-xs text-gray-400">
                            <span className={`h-2 w-2 rounded-full ${SEVERITY_DOT[s]}`} />
                            Pedidos · {SEVERITY_LABEL[s].toLowerCase()}
                        </p>
                        <p className="mt-1 text-2xl font-bold text-white">{bySeverity(s)}</p>
                    </div>
                ))}
                <div className={`${cardClass} p-4`}>
                    <p className="text-xs text-gray-400">Productos con stock descuadrado</p>
                    <p className="mt-1 text-2xl font-bold text-white">{report.products.length}</p>
                </div>
            </div>

            {visibleOrderKinds.length + visibleProductKinds.length > 0 && (
                <nav aria-label="Tipo de irregularidad" className="mb-3 flex flex-wrap gap-2">
                    <Link href={href(null)} className={chip(!filtered)}>
                        Todas
                    </Link>
                    {visibleOrderKinds.map((k) => (
                        <Link key={k} href={href(k)} className={chip(orderKind === k)}>
                            <span className={`h-2 w-2 rounded-full ${SEVERITY_DOT[ORDER_ISSUE_META[k].severity]}`} />
                            {ORDER_ISSUE_META[k].label}
                            <span className="text-xs text-gray-400">{countsByKind[k]}</span>
                        </Link>
                    ))}
                    {visibleProductKinds.map((k) => (
                        <Link key={k} href={href(k)} className={chip(productKind === k)}>
                            {PRODUCT_ISSUE_META[k].label}
                            <span className="text-xs text-gray-400">{countsByKind[k]}</span>
                        </Link>
                    ))}
                </nav>
            )}

            {hint && <p className="mb-4 text-sm text-gray-400">{hint}</p>}

            {showOrders && (
                <section className="mb-8">
                    <h2 className="mb-2 text-sm font-semibold text-gray-300">Pedidos ({orders.length})</h2>
                    {orders.length === 0 ? (
                        <p className={`${cardClass} p-4 text-sm text-gray-400`}>Ningún pedido con irregularidades.</p>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {orders.map((o) => {
                                const status = getOrderStatusMeta(o.status);
                                return (
                                    <Link
                                        key={o.id}
                                        href={`/admin/orders/${o.id}`}
                                        className={`${cardClass} block p-4 transition hover:border-gray-600`}
                                    >
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                            <span className="font-medium text-white">#{shortId(o.id)}</span>
                                            <span className="min-w-0 flex-1 truncate text-sm text-gray-300">
                                                {o.customerName}
                                            </span>
                                            <span className={`rounded border px-2 py-0.5 text-xs ${status.color}`}>
                                                {status.label}
                                            </span>
                                            <span className="text-sm text-gray-400">{money(o.total)}</span>
                                            <span className="text-xs text-gray-500">{shortDate(o.createdAt)}</span>
                                        </div>
                                        <ul className="mt-2 flex flex-col gap-1">
                                            {o.issues.map((i) => (
                                                <li key={i.kind} className="flex items-start gap-2 text-sm">
                                                    <span
                                                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${SEVERITY_DOT[i.severity]}`}
                                                    />
                                                    <span>
                                                        <span className={`font-medium ${SEVERITY_TEXT[i.severity]}`}>
                                                            {ORDER_ISSUE_META[i.kind].label}:
                                                        </span>{" "}
                                                        <span className="text-gray-400">{i.detail}</span>
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    </Link>
                                );
                            })}
                        </div>
                    )}
                </section>
            )}

            {showProducts && (
                <section>
                    <h2 className="mb-1 text-sm font-semibold text-gray-300">Stock descuadrado ({products.length})</h2>
                    <p className="mb-3 text-xs text-gray-500">
                        Lo reservado debería ser la suma de los pedidos no cancelados sin inventario asignado más las
                        ventas escaneadas pendientes. Suele venir de pedidos pasados a reembolsado/fallido o de ediciones
                        a mano del stock.
                    </p>
                    {products.length === 0 ? (
                        <p className={`${cardClass} p-4 text-sm text-gray-400`}>Los contadores de stock cierran.</p>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {products.map((p) => (
                                <div key={p.productId} className={`${cardClass} p-4`}>
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                        <Link
                                            href={`/admin/products/${p.productId}`}
                                            className="min-w-0 flex-1 truncate text-sm text-white hover:underline"
                                        >
                                            {p.name}
                                        </Link>
                                        {p.sku && <span className="font-mono text-xs text-gray-500">{p.sku}</span>}
                                        <span className="text-xs text-gray-400">
                                            Disp. {p.availableStock} · Res. {p.reservedStock} · Total {p.totalStock}
                                        </span>
                                    </div>
                                    <ul className="mt-2 flex flex-col gap-1 text-sm">
                                        {p.issues.map((i) => (
                                            <li key={i.kind}>
                                                <span className="font-medium text-amber-300">
                                                    {PRODUCT_ISSUE_META[i.kind].label}:
                                                </span>{" "}
                                                <span className="text-gray-400">{i.detail}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    {p.reservingOrderIds.length > 0 && (
                                        <p className="mt-2 flex flex-wrap gap-x-2 text-xs text-gray-500">
                                            Pedidos que reservan:
                                            {p.reservingOrderIds.map((id) => (
                                                <Link key={id} href={`/admin/orders/${id}`} className="text-brand hover:underline">
                                                    #{shortId(id)}
                                                </Link>
                                            ))}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            )}
        </div>
    );
}
