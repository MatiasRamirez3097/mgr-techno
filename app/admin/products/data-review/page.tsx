import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { cardClass } from "@/components/admin/ui/styles";
import { ProductDataReviewCard } from "@/components/admin/productDataReview/ProductDataReviewCard";
import { listProductDataReviews } from "@/services/productDataReview/listProductDataReviews";
import { getProductDataReviewSettings } from "@/services/settings/getProductDataReviewSettings";
import type { ProductDataReviewStatus } from "@/types/shared/productDataReview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Revisión de datos" };

const STATUSES: { id: ProductDataReviewStatus; label: string; empty: string }[] = [
    { id: "pending", label: "Para aprobar", empty: "No hay cambios esperando aprobación." },
    { id: "applied", label: "Aplicadas", empty: "Todavía no se aplicó ninguna revisión." },
    { id: "no_changes", label: "Sin cambios", empty: "Ningún producto quedó sin cambios todavía." },
    { id: "rejected", label: "Descartadas", empty: "No hay revisiones descartadas." },
];

interface Props {
    searchParams: Promise<{ status?: string; page?: string }>;
}

export default async function ProductDataReviewPage({ searchParams }: Props) {
    const params = await searchParams;
    const status = STATUSES.find((s) => s.id === params.status)?.id ?? "pending";
    const page = Math.max(Number(params.page) || 1, 1);

    const [{ reviews, counts, total, pageSize }, settings] = await Promise.all([
        listProductDataReviews(status, page),
        getProductDataReviewSettings(),
    ]);
    const pages = Math.max(Math.ceil(total / pageSize), 1);

    const chip = (active: boolean) =>
        `inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
            active
                ? "border-brand bg-brand/15 text-white"
                : "border-gray-700 bg-gray-900 text-gray-300 hover:border-gray-500 hover:text-white"
        }`;
    const href = (s: ProductDataReviewStatus, p = 1) =>
        `/admin/products/data-review?status=${s}${p > 1 ? `&page=${p}` : ""}`;

    return (
        <div className="max-w-5xl">
            <AdminPageHeader
                title="Revisión de datos"
                description="Peso, medidas de la caja, GTIN, MPN y marca que investiga la tarea programada de la PC (tools/product-data-review)."
            />

            <div className={`${cardClass} mb-6 flex flex-col gap-1 p-4 text-sm text-gray-300`}>
                <p>
                    <span className="font-semibold text-white">{counts.notReviewed.toLocaleString("es-AR")}</span>{" "}
                    productos sin revisar todavía (sin combos).
                </p>
                <p className="text-gray-400">
                    {settings.productDataReviewRequiresApproval
                        ? "Los cambios esperan tu aprobación."
                        : "Los cambios se aplican solos, salvo los de confianza baja."}{" "}
                    <Link href="/admin/settings" className="text-brand hover:underline">
                        Cambiar en Configuración
                    </Link>
                </p>
            </div>

            <nav className="mb-6 flex flex-wrap gap-2" aria-label="Estado">
                {STATUSES.map((s) => (
                    <Link key={s.id} href={href(s.id)} className={chip(s.id === status)}>
                        {s.label}
                        <span className="text-xs text-gray-400">{counts[s.id].toLocaleString("es-AR")}</span>
                    </Link>
                ))}
            </nav>

            {reviews.length === 0 ? (
                <p className={`${cardClass} p-6 text-sm text-gray-400`}>
                    {STATUSES.find((s) => s.id === status)!.empty}
                </p>
            ) : (
                <div className="flex flex-col gap-4">
                    {reviews.map((review) => (
                        <ProductDataReviewCard key={review.id} review={review} />
                    ))}
                </div>
            )}

            {pages > 1 && (
                <div className="mt-6 flex items-center justify-between text-sm text-gray-400">
                    {page > 1 ? (
                        <Link href={href(status, page - 1)} className="hover:text-white">
                            ← Anteriores
                        </Link>
                    ) : (
                        <span />
                    )}
                    <span>
                        Página {page} de {pages}
                    </span>
                    {page < pages ? (
                        <Link href={href(status, page + 1)} className="hover:text-white">
                            Siguientes →
                        </Link>
                    ) : (
                        <span />
                    )}
                </div>
            )}
        </div>
    );
}
