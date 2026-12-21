import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models/Product";
import { activeInstallmentPromoMatch } from "./installmentPromoMatch";

// Hay algún producto publicado y con stock en la promo de cuotas: el menú
// muestra el acceso a /productos/cuotas-sin-interes sólo en ese caso.
export const hasInstallmentPromoProducts = unstable_cache(
    async () => {
        try {
            await connectDB();
            const found = await ProductModel.exists({
                status: "publish",
                isAvailable: true,
                ...activeInstallmentPromoMatch(),
            });
            return Boolean(found);
        } catch (error) {
            console.error("No se pudo consultar la promo de cuotas:", error);
            return false;
        }
    },
    ["has_installment_promo_products"],
    { revalidate: 60, tags: ["catalog-products"] },
);
