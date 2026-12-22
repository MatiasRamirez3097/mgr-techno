"use client";

import { useSyncExternalStore } from "react";
import { ProductRow } from "@/components/home/ProductRow";
import { hasActiveInstallmentPromo } from "@/lib/pricing";
import { INSTALLMENT_PROMO_PATH } from "@/lib/heroSlides/heroSlideDefaults";
import type { ProductDTO } from "@/types/shared/product";

const subscribe = () => () => {};

const activeIds = (products: ProductDTO[]) =>
    products
        .filter((p) => hasActiveInstallmentPromo(p))
        .map((p) => p.id)
        .join(",");

/**
 * Fila de la home con productos en la promo de 3 cuotas sin interés. La home se
 * cachea 12 horas: la vigencia se vuelve a mirar en el navegador para no mostrar
 * productos cuya promo ya terminó (la fila desaparece si no queda ninguno).
 */
export function InstallmentPromoRow({
    products,
    serverActiveIds,
}: {
    products: ProductDTO[];
    serverActiveIds: string;
}) {
    const ids = useSyncExternalStore(
        subscribe,
        () => activeIds(products),
        () => serverActiveIds,
    );
    const active = new Set(ids ? ids.split(",") : []);

    return (
        <ProductRow
            title="💳 3 cuotas sin interés · mismo precio que en efectivo"
            products={products.filter((p) => active.has(p.id))}
            href={INSTALLMENT_PROMO_PATH}
            linkLabel="Ver todos"
        />
    );
}
