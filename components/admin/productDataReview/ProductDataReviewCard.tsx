"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";
import {
    PRODUCT_DATA_FIELDS,
    PRODUCT_DATA_FIELD_LABELS,
    isSameValue,
    type FieldDecision,
    type FieldDecisions,
    type ProductDataField,
    type ProductDataValues,
} from "@/lib/productDataReview/fields";
import type { ProductDataConfidence, ProductDataReviewDTO } from "@/types/shared/productDataReview";

const CONFIDENCE: Record<ProductDataConfidence, { label: string; className: string }> = {
    high: { label: "Confianza alta", className: "border-green-500/30 bg-green-500/10 text-green-300" },
    medium: { label: "Confianza media", className: "border-amber-500/30 bg-amber-500/10 text-amber-300" },
    low: { label: "Confianza baja", className: "border-red-500/30 bg-red-500/10 text-red-300" },
};

const number = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 2 });

function formatValue(field: ProductDataField, values: ProductDataValues): string {
    const value = values[field];
    if (value === undefined) return "—";
    if (field === "weight") return `${number(value as number)} kg`;
    if (field === "dimensions") {
        const d = value as NonNullable<ProductDataValues["dimensions"]>;
        return `${number(d.length)} × ${number(d.width)} × ${number(d.height)} cm`;
    }
    return String(value);
}

const formatDate = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

export function ProductDataReviewCard({ review }: { review: ProductDataReviewDTO }) {
    const router = useRouter();
    const fields = PRODUCT_DATA_FIELDS.filter((f) => review.proposed[f] !== undefined);
    const isPending = review.status === "pending";
    const [decisions, setDecisions] = useState<FieldDecisions>(() =>
        Object.fromEntries(fields.map((f) => [f, review.decisions[f] ?? "new"])),
    );
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [requeued, setRequeued] = useState(false);

    const post = async (url: string, body: unknown, label: string) => {
        setBusy(label);
        setError(null);
        try {
            const res = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No se pudo guardar");
            if (label === "requeue") {
                setRequeued(true);
                setBusy(null);
            }
            router.refresh();
        } catch (e) {
            setError(e instanceof Error ? e.message : "No se pudo guardar");
            setBusy(null);
        }
    };

    const resolve = (action: "apply" | "reject") =>
        post(`/api/admin/product-data-reviews/${review.id}`, action === "apply" ? { action, decisions } : { action }, action);
    const requeue = () => post("/api/admin/product-data-reviews/requeue", { productIds: [review.productId] }, "requeue");

    const setDecision = (field: ProductDataField, decision: FieldDecision) =>
        setDecisions((prev) => ({ ...prev, [field]: decision }));
    const applyCount = fields.filter((f) => decisions[f] !== "keep").length;
    const confidence = CONFIDENCE[review.confidence];

    return (
        <article className={`${cardClass} flex flex-col gap-4 p-4 sm:p-5`}>
            <header className="flex items-start gap-3">
                {review.productImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={review.productImage}
                        alt=""
                        className="h-14 w-14 shrink-0 rounded-lg bg-white object-contain"
                    />
                ) : (
                    <div className="h-14 w-14 shrink-0 rounded-lg bg-gray-800" />
                )}
                <div className="min-w-0 flex-1">
                    <Link
                        href={`/admin/products/${review.productId}`}
                        className="font-semibold text-white hover:text-brand break-words"
                    >
                        {review.productName}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-400">
                        <span className={`rounded-full border px-2 py-0.5 ${confidence.className}`}>
                            {confidence.label}
                        </span>
                        <span>Revisado {formatDate(review.createdAt)}</span>
                        {review.resolvedAt && !isPending && (
                            <span>
                                · {review.autoApplied ? "Aplicado solo" : `Resuelto por ${review.resolvedBy}`}{" "}
                                {formatDate(review.resolvedAt)}
                            </span>
                        )}
                    </div>
                </div>
            </header>

            {review.notes && <p className="text-sm text-gray-300 whitespace-pre-line">{review.notes}</p>}

            {fields.length > 0 && (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left text-xs text-gray-500">
                                <th className="py-1.5 pr-3 font-medium">Campo</th>
                                <th className="py-1.5 pr-3 font-medium">Anterior</th>
                                <th className="py-1.5 pr-3 font-medium">Nuevo</th>
                                {isPending && <th className="py-1.5 font-medium">Usar</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800">
                            {fields.map((field) => {
                                // El producto se editó a mano desde que se propuso el cambio
                                const changedSince =
                                    isPending &&
                                    !(review.current[field] === undefined && review.previous[field] === undefined) &&
                                    !isSameValue(field, review.current, review.previous);
                                const keep = decisions[field] === "keep";
                                return (
                                    <tr key={field} className="align-top">
                                        <td className="py-2 pr-3 text-gray-400">{PRODUCT_DATA_FIELD_LABELS[field]}</td>
                                        <td className={`py-2 pr-3 ${keep || !isPending ? "text-gray-200" : "text-gray-500"}`}>
                                            {formatValue(field, review.previous)}
                                            {changedSince && (
                                                <span className="mt-0.5 block text-xs text-amber-300">
                                                    Hoy: {formatValue(field, review.current)}
                                                </span>
                                            )}
                                        </td>
                                        <td
                                            className={`py-2 pr-3 ${
                                                isPending
                                                    ? keep
                                                        ? "text-gray-500 line-through"
                                                        : "font-medium text-white"
                                                    : review.decisions[field] === "keep"
                                                      ? "text-gray-500 line-through"
                                                      : "text-white"
                                            }`}
                                        >
                                            {formatValue(field, review.proposed)}
                                        </td>
                                        {isPending && (
                                            <td className="py-2">
                                                <div className="inline-flex overflow-hidden rounded-lg border border-gray-700 text-xs">
                                                    {(["keep", "new"] as FieldDecision[]).map((d) => (
                                                        <button
                                                            key={d}
                                                            type="button"
                                                            onClick={() => setDecision(field, d)}
                                                            className={`px-3 py-1.5 transition ${
                                                                decisions[field] === d
                                                                    ? "bg-brand text-white"
                                                                    : "bg-gray-900 text-gray-300 hover:bg-gray-800"
                                                            }`}
                                                        >
                                                            {d === "keep" ? "Anterior" : "Nuevo"}
                                                        </button>
                                                    ))}
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {review.sources.length > 0 && (
                <ul className="flex flex-col gap-1 text-xs text-gray-400">
                    {review.sources.map((s) => (
                        <li key={s.url} className="break-all">
                            <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                                {s.url}
                            </a>
                            {s.note && <span> — {s.note}</span>}
                        </li>
                    ))}
                </ul>
            )}

            {error && <p className="text-sm text-red-400">{error}</p>}

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                {isPending ? (
                    <>
                        <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => resolve("reject")}
                            className={buttonClass.secondary}
                        >
                            {busy === "reject" ? "Descartando..." : "Descartar todo"}
                        </button>
                        <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => resolve("apply")}
                            className={buttonClass.primary}
                        >
                            {busy === "apply"
                                ? "Guardando..."
                                : applyCount === 0
                                  ? "Conservar todo"
                                  : `Aplicar ${applyCount === fields.length ? "todo" : `${applyCount} de ${fields.length}`}`}
                        </button>
                    </>
                ) : requeued ? (
                    <p className="text-sm text-gray-400">Vuelve a la cola: la tarea lo revisa en la próxima corrida.</p>
                ) : (
                    <button type="button" disabled={busy !== null} onClick={requeue} className={buttonClass.secondary}>
                        {busy === "requeue" ? "Guardando..." : "Revisar de nuevo"}
                    </button>
                )}
            </div>
        </article>
    );
}
