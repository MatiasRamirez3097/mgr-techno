"use client";

import Link from "next/link";
import { useDailyDealEndsAt } from "@/components/providers/DailyDealProvider";
import { DealCountdown } from "./DealCountdown";
import { discountPercentOf } from "@/lib/dailyDeals/discount";
import { isSoldOut } from "@/lib/dailyDeals/soldOut";

/**
 * Aviso con cuenta regresiva en la página del producto, si está en la oferta del día. Si se agotó
 * durante la oferta, avisa que se agotó en lugar de la cuenta regresiva.
 */
export function ProductDailyDealBanner({
    productId,
    regularPrice,
    salePrice,
    availableStock,
}: {
    productId: string;
    regularPrice: number;
    salePrice?: number | null;
    availableStock?: number | null;
}) {
    const endsAt = useDailyDealEndsAt(productId);
    if (!endsAt) return null;
    const discount = discountPercentOf(regularPrice, salePrice);

    if (isSoldOut(availableStock)) {
        return (
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-red-500/50 bg-red-500/10 p-4">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-black uppercase tracking-wider text-red-400">
                            ¡Agotado en la oferta del día!
                        </span>
                        {discount > 0 && (
                            <span className="rounded bg-gray-700 px-2 py-0.5 text-xs font-black text-gray-300 line-through">
                                -{discount}% OFF
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">Volaron. Mañana elegimos productos nuevos con descuento.</p>
                </div>
                <Link
                    href="/ofertas-del-dia"
                    className="shrink-0 rounded-lg border border-brand/60 px-4 py-2 text-sm font-bold text-brand hover:bg-brand/10 transition-colors"
                >
                    Ver las demás ofertas
                </Link>
            </div>
        );
    }

    return (
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-brand/50 bg-brand/10 p-4">
            <div>
                <div className="flex items-center gap-2">
                    <Link
                        href="/ofertas-del-dia"
                        className="text-sm font-black uppercase tracking-wider text-brand hover:underline"
                    >
                        ⚡ Oferta del día
                    </Link>
                    {discount > 0 && (
                        <span className="rounded bg-brand px-2 py-0.5 text-xs font-black text-white">-{discount}% OFF</span>
                    )}
                </div>
                <p className="text-xs text-gray-400 mt-0.5">Este precio vale sólo hasta la medianoche.</p>
            </div>
            <DealCountdown endsAt={endsAt} variant="large" />
        </div>
    );
}
