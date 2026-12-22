export const revalidate = 43200;

import type { Metadata } from "next";
import { getProductsNew } from "@/services/products/getProductsNew";
import { getProductsOnSale } from "@/services/products/getProductsOnSale";
import { getCategoriesBase } from "@/services/categories/getCategoriesBase";
import { getHeroSlides } from "@/services/heroSlides/getHeroSlides";
import { HeroCarousel } from "@/components/home/HeroCarousel";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { ProductRow } from "@/components/home/ProductRow";
import { InstallmentPromoRow } from "@/components/home/InstallmentPromoRow";
import { getCatalogProducts } from "@/services/products/getCatalogProducts";
import { hasActiveInstallmentPromo } from "@/lib/pricing";
import { isInstallmentPromoHref } from "@/lib/heroSlides/heroSlideDefaults";
import type { ProductDTO } from "@/types/shared/product";

export const metadata: Metadata = {
    title: "MGR Techno | Tienda de Computación, PC Gamer y Hardware en Argentina",
    description:
        "Encontrá las mejores ofertas en placas de video, procesadores, memorias RAM, monitores y armados de PC en MGR Techno. Envíos a todo el país con garantía oficial.",
    alternates: {
        canonical: "/",
    },
};

export default async function HomePage() {
    const [onSale, categories, newProducts, allHeroSlides, promoCatalog] =
        await Promise.all([
            getProductsOnSale(8),
            getCategoriesBase({}),
            getProductsNew(8),
            getHeroSlides({ activeOnly: true }),
            // Si falla, la home sigue sin la fila de la promo de cuotas
            getCatalogProducts({ installmentPromo: true }, 1, 8).catch(
                (error) => {
                    console.error("Error leyendo la promo de cuotas:", error);
                    return null;
                },
            ),
        ]);
    const promoProducts = (promoCatalog?.products ?? []) as ProductDTO[];
    // Sin productos en la promo, el banner que lleva a su página no se muestra
    const heroSlides =
        promoProducts.length > 0
            ? allHeroSlides
            : allHeroSlides.filter((s) => !isInstallmentPromoHref(s.href));
    return (
        <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col gap-14">
            {/* Hero */}
            <HeroCarousel slides={heroSlides} />

            {/* Categorías */}
            <CategoryGrid categories={categories} />

            {/* Promo de 3 cuotas sin interés al precio de contado */}
            <InstallmentPromoRow
                products={promoProducts}
                serverActiveIds={promoProducts
                    .filter((p) => hasActiveInstallmentPromo(p))
                    .map((p) => p.id)
                    .join(",")}
            />

            {/* Productos en oferta */}
            <ProductRow
                title="🔥 Ofertas"
                products={onSale}
                href="/productos/ofertas"
                linkLabel="Ver todas las ofertas"
            />

            {/* Productos nuevos */}
            <ProductRow
                title="✨ Novedades"
                products={newProducts}
                href="/productos"
                linkLabel="Ver todos"
            />
        </div>
    );
}
