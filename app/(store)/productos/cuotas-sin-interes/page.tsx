import type { Metadata } from "next";
import { Suspense } from "react";

import { ProductsView } from "@/components/products/ProductsView";
import { ProductsLoading } from "@/components/products/ProductsLoading";
import { extractAttributeFiltersFromSearchParams } from "@/services/products/extractAttributeFilters";

import type { ProductOrderBy } from "@/types/shared/product";

export const metadata: Metadata = {
    title: "3 Cuotas sin Interés al Precio de Contado",
    description:
        "Productos de hardware que podés pagar con tarjeta de crédito en 3 cuotas sin interés al mismo precio que en efectivo. Envíos a todo el país desde Rosario.",
    alternates: {
        canonical: "/productos/cuotas-sin-interes",
    },
};

interface Props {
    searchParams: Promise<
        Record<string, string | string[] | undefined> & {
            limit?: string;
            search?: string;
            page?: string;
            orderby?: ProductOrderBy;
            brand?: string;
            isOutlet?: string;
        }
    >;
}

// Productos con la promo "3 cuotas sin interés al precio de contado" vigente
export default async function InstallmentPromoProductsPage({
    searchParams,
}: Props) {
    const resolvedSearchParams = await searchParams;
    const { limit, search, page, orderby, brand, isOutlet } =
        resolvedSearchParams;
    const attributeFilters =
        extractAttributeFiltersFromSearchParams(resolvedSearchParams);

    const suspenseKey = JSON.stringify(resolvedSearchParams);

    return (
        <Suspense key={suspenseKey} fallback={<ProductsLoading />}>
            <ProductsView
                installmentPromo
                limit={limit}
                search={search}
                page={page}
                orderby={orderby}
                brand={brand}
                isOutlet={isOutlet}
                attributeFilters={attributeFilters}
            />
        </Suspense>
    );
}
