import { getCatalogProducts } from "@/services/products/getCatalogProducts";

import { ProductCard } from "@/components/productCard/ProductCard";
import { SortSelector } from "@/components/products/SortSelector";
import { AdminPagination } from "../admin/AdminPagination";
import type { ProductOrderBy } from "@/types/shared/product";
import { FilterButton } from "../layout/FilterButton";
import { SearchTracker } from "@/components/analytics/SearchTracker";

interface Props {
    brand?: string;
    categoryId?: string;
    category?: string;
    search?: string;
    onSale?: boolean;
    installmentPromo?: boolean;
    isOutlet?: string;
    page?: string;
    limit?: string;
    orderby?: ProductOrderBy;
    attributeFilters?: Record<string, string[]>;
}

export async function ProductsView({
    brand,
    category,
    categoryId,
    onSale,
    installmentPromo,
    isOutlet,
    search,
    page,
    limit,
    orderby,
    attributeFilters,
}: Props) {
    const currentPage = Math.max(1, Number(page) || 1);
    const currentLimit = Number(limit) || 12;

    const isOutletFilter = isOutlet === "true" ? true : undefined;

    const { availableBrands, availableAttributes, products, pagination } =
        await getCatalogProducts(
            {
                onSale,
                installmentPromo,
                isOutlet: isOutletFilter,
                category,
                categoryId,
                search,
                orderby,
                brand,
                inStockOnly: true,
                attributeFilters,
            },
            currentPage,
            currentLimit,
        );

    const title = search
        ? `Resultados para "${search}"`
        : isOutletFilter
          ? "Zona Outlet"
          : installmentPromo
            ? "3 cuotas sin interés al precio de contado"
            : onSale
            ? "Productos en Oferta"
            : category
              ? category.replace(/-/g, " ")
              : "Todos los productos";

    return (
        <main className="max-w-6xl mx-auto px-4 py-10">
            {search?.trim() && (
                <SearchTracker query={search} results={pagination.totalItems} />
            )}
            <div className="flex items-center justify-between mb-8 gap-4 flex-wrap border-b border-gray-800 pb-4">
                <div>
                    <h1
                        className={`text-2xl font-bold text-white flex items-center gap-3 ${installmentPromo ? "" : "capitalize"}`}
                    >
                        {title}
                        {isOutletFilter && (
                            <span className="text-xs px-2 py-1 bg-purple-500/20 text-purple-400 border border-purple-500/30 rounded-md">
                                OFERTAS ESPECIALES
                            </span>
                        )}
                    </h1>
                    <p className="text-sm text-gray-400 mt-1">
                        {pagination.totalItems} producto
                        {pagination.totalItems !== 1 ? "s" : ""}
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <SortSelector />
                    <FilterButton
                        brands={availableBrands}
                        attributes={availableAttributes}
                        initialIsOutlet={isOutletFilter}
                    />
                </div>
            </div>

            {installmentPromo && (
                <div className="mb-8 rounded-2xl border border-sky-500/40 bg-sky-950/50 p-5 flex flex-col gap-1.5">
                    <p className="text-base font-bold text-white">
                        Pagá con tarjeta de crédito en 3 cuotas sin interés, al mismo
                        precio que en efectivo o transferencia.
                    </p>
                    <p className="text-sm text-sky-100/80">
                        Si sumás al carrito productos sin la promo, esos
                        mantienen su precio de lista con tarjeta de crédito.
                    </p>
                    <p className="text-[11px] text-gray-500">
                        TEA 0,00 % · CFT 0,00 %. Promo sujeta a stock y
                        vigencia de cada producto.
                    </p>
                </div>
            )}

            {products.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-500 bg-gray-900/50 rounded-2xl border border-gray-800">
                    <p className="text-lg font-medium text-gray-400">
                        {installmentPromo
                            ? "En este momento no hay productos con la promo de cuotas"
                            : "No se encontraron productos"}
                    </p>
                    <p className="text-sm">
                        Intentá con otra búsqueda o eliminá algunos filtros.
                    </p>
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                        {products.map((product: any, index: number) => (
                            <ProductCard
                                key={product.id}
                                product={product}
                                priority={index < 4}
                            />
                        ))}
                    </div>

                    <div className="mt-12">
                        <AdminPagination {...pagination} />
                    </div>
                </>
            )}
        </main>
    );
}
