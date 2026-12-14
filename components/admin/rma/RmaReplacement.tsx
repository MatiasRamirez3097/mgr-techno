"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProductSelector, type ProductOption } from "@/components/admin/ProductSelector";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";

interface Props {
    rmaId: string;
    productName: string;
    hasProduct: boolean;
    replacementOrderId: string | null;
    // El caso tiene pedido original y un estado que admite reemplazo
    canReplace: boolean;
    reason: string | null;
}

/**
 * Reemplazo por garantía: genera un pedido sin cargo con el mismo producto (u otro
 * equivalente). El serial se asigna desde el pedido, como en cualquier venta.
 */
export function RmaReplacement({ rmaId, productName, hasProduct, replacementOrderId, canReplace, reason }: Props) {
    const router = useRouter();
    const [other, setOther] = useState(!hasProduct);
    const [product, setProduct] = useState<ProductOption | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    if (replacementOrderId) {
        return (
            <section className={`${cardClass} p-4 sm:p-6`}>
                <h2 className="mb-2 text-base font-bold text-white">Reemplazo</h2>
                <p className="text-sm text-gray-300">
                    Pedido sin cargo{" "}
                    <Link href={`/admin/orders/${replacementOrderId}`} className="text-brand hover:underline">
                        #{replacementOrderId.slice(-6).toUpperCase()}
                    </Link>
                    . Asigná el serial desde el pedido.
                </p>
            </section>
        );
    }

    async function create() {
        setBusy(true);
        setError("");
        try {
            const res = await fetch(`/api/admin/rma/${rmaId}/replacement`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(other && product ? { productId: product.id } : {}),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "No se pudo generar el reemplazo");
            router.push(`/admin/orders/${data.data.orderId}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo generar el reemplazo");
            setBusy(false);
        }
    }

    return (
        <section className={`${cardClass} flex flex-col gap-3 p-4 sm:p-6`}>
            <h2 className="text-base font-bold text-white">Reemplazo</h2>
            {!canReplace ? (
                <p className="text-sm text-gray-400">{reason}</p>
            ) : (
                <>
                    <p className="text-sm text-gray-400">
                        Genera un pedido sin cargo para el cliente: reserva el stock, no se factura y no cuenta como venta.
                    </p>
                    {hasProduct && (
                        <label className="flex items-center gap-2 text-sm text-gray-300">
                            <input type="checkbox" checked={other} onChange={(e) => setOther(e.target.checked)} className="h-4 w-4 accent-brand" />
                            Entregar otro producto (equivalente) en vez de {productName}
                        </label>
                    )}
                    {other && <ProductSelector value={product} onChange={setProduct} excludeBundles />}
                    <div>
                        <button
                            type="button"
                            onClick={create}
                            disabled={busy || (other && !product)}
                            className={buttonClass.secondary}
                        >
                            {busy ? "Generando..." : "Generar pedido de reemplazo"}
                        </button>
                    </div>
                    {error && <p className="text-sm text-red-400">{error}</p>}
                </>
            )}
        </section>
    );
}
