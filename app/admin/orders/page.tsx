export const dynamic = "force-dynamic";

import Link from "next/link";
import { formatOrderDate } from "@/lib/utils/orderDate";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminSearch } from "@/components/admin/AdminSearch";
import { OrderStatusFilter } from "@/components/admin/OrderStatusFilter";
import { getOrders } from "@/services/orders/getOrders";
import type { OrderDTO } from "@/types/shared/order";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { buttonClass } from "@/components/admin/ui/styles";
import { ResponsiveTable } from "@/components/admin/ui/ResponsiveTable";
import { OrderNextStepButton } from "@/components/admin/orders/OrderNextStepButton";
import { getOrderStatusMeta } from "@/components/admin/orders/orderStatusMeta";


interface Props {
    searchParams: Promise<{
        page?: string;
        per_page?: string;
        search?: string;
        status?: string;
    }>;
}

export default async function AdminOrdersPage({ searchParams }: Props) {
    const { page, per_page, search, status } = await searchParams;
    const currentPage = parseInt(page || "1");
    const perPage = parseInt(per_page || "20");

    const { orders, total, totalPages } = await getOrders({
        search,
        status,
        page: currentPage,
        adminView: true,
    });

    return (
        <div>
            <AdminPageHeader
                title="Órdenes"
                actions={
                    <>
                        <AdminSearch placeholder="Buscar por email o cliente..." />
                        <Link href="/admin/orders/new" className={buttonClass.primary}>
                            + Nueva orden
                        </Link>
                    </>
                }
            />

            <div className="mb-6">
                <OrderStatusFilter />
            </div>

            <ResponsiveTable
                rows={orders}
                getRowKey={(order) => order.id.toString()}
                rowHref={(order) => `/admin/orders/${order.id.toString()}`}
                minWidth="960px"
                empty={
                    <>
                        No se encontraron órdenes
                        {search ? ` para "${search}"` : ""}
                        {status && status !== "all"
                            ? ` con estado "${getOrderStatusMeta(status).label}"`
                            : ""}
                    </>
                }
                columns={[
                    {
                        key: "number",
                        header: "#",
                        mobile: "hidden",
                        className: "text-white font-medium whitespace-nowrap",
                        cell: (order) => (
                            <>
                                #{shortId(order)}
                                {order.source === "rma" && (
                                    <span className="ml-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300">
                                        Garantía
                                    </span>
                                )}
                            </>
                        ),
                    },
                    {
                        key: "customer",
                        header: "Cliente",
                        mobile: "title",
                        cell: (order) => (
                            <>
                                <span className="md:hidden text-gray-400 font-normal">#{shortId(order)} · </span>
                                <span className="text-white">
                                    {order.billing?.firstName} {order.billing?.lastName}
                                </span>
                                <span className="hidden md:block text-xs text-gray-400">{order.customerEmail}</span>
                            </>
                        ),
                    },
                    {
                        key: "email",
                        header: "Email",
                        mobile: "subtitle",
                        desktop: false,
                        cell: (order) => order.customerEmail,
                    },
                    {
                        key: "status",
                        header: "Estado",
                        mobile: "badge",
                        cell: (order) => {
                            const s = statusOf(order.status);
                            return (
                                <span className={`whitespace-nowrap text-xs font-medium px-2.5 py-1 rounded-full border ${s.color}`}>
                                    {s.label}
                                </span>
                            );
                        },
                    },
                    {
                        key: "billing",
                        header: "Facturación",
                        mobile: "badge",
                        cell: (order) => <BillingBadge order={order} />,
                    },
                    {
                        key: "total",
                        header: "Total",
                        className: "text-white whitespace-nowrap",
                        cell: (order) => `$${order.total.toLocaleString("es-AR")}`,
                    },
                    {
                        key: "date",
                        header: "Fecha",
                        className: "text-gray-400 whitespace-nowrap",
                        cell: (order) => formatOrderDate(order.createdAt),
                    },
                    {
                        key: "next",
                        header: "Siguiente paso",
                        mobile: "actions",
                        align: "right",
                        cell: (order) => (
                            <OrderNextStepButton
                                orderId={order.id.toString()}
                                status={order.status}
                                shippingMethod={order.shippingMethod?.method}
                                paymentBlocked={isPaymentBlocked(order)}
                            />
                        ),
                    },
                    {
                        key: "actions",
                        header: "Acciones",
                        align: "right",
                        mobile: "hidden",
                        cell: (order) => (
                            <Link
                                href={`/admin/orders/${order.id.toString()}`}
                                title="Ver detalle de orden"
                                aria-label="Ver detalle de orden"
                                className="ml-auto w-8 h-8 rounded-lg border bg-gray-800/80 border-gray-700/80 text-gray-300 hover:text-brand hover:bg-brand/10 hover:border-brand/40 flex items-center justify-center transition-all"
                            >
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="w-4 h-4"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth={1.8}
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                                    />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                            </Link>
                        ),
                    },
                ]}
            />

            <div className="mt-4">
                <AdminPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={total}
                    limit={perPage}
                />
            </div>
        </div>
    );
}

const shortId = (order: OrderDTO) => order.id.toString().slice(-6).toUpperCase();

const statusOf = getOrderStatusMeta;

// Igual que PUT /api/admin/orders/[id]: sin pago confirmado (y sin efectivo) no se puede avanzar
const isPaymentBlocked = (order: OrderDTO) =>
    order.paymentStatus !== "paid" && !(order.payments || []).some((p) => p.method === "cash");

function BillingBadge({ order }: { order: OrderDTO }) {
    const fiscalInvoice = order.vouchers?.find((v) => v.type === "fiscal_invoice");
    const receipt = order.vouchers?.find((v) => v.type === "non_fiscal_receipt");
    if (fiscalInvoice) {
        return (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium px-2.5 py-1 rounded-full border text-emerald-400 bg-emerald-400/10 border-emerald-400/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Factura AFIP{fiscalInvoice.number ? ` #${fiscalInvoice.number}` : ""}
            </span>
        );
    }
    if (receipt) {
        return (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium px-2.5 py-1 rounded-full border text-sky-400 bg-sky-400/10 border-sky-400/20">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                Comprobante{receipt.number ? ` #${receipt.number}` : ""}
            </span>
        );
    }
    return (
        <span className="inline-flex items-center whitespace-nowrap text-xs font-medium px-2.5 py-1 rounded-full border text-gray-400 bg-gray-400/10 border-gray-400/20">
            Sin facturar
        </span>
    );
}
