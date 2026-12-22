import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models/Product";
import { mapProductToDTO } from "@/lib/mappers/productMapper";
import type { ProductDB } from "@/types/backend/product";
import type { CartProductSnapshot } from "@/types/shared/product";

/**
 * Precio, stock y promo de cuotas vigentes de los productos del carrito.
 * El carrito vive en localStorage: sin esto, el checkout mostraría precios
 * o promos viejas mientras createOrder cobra lo vigente.
 */
export async function getCartProducts(
    ids: string[],
): Promise<CartProductSnapshot[]> {
    await connectDB();

    const products = await ProductModel.find({
        _id: { $in: ids },
        status: "publish",
    }).lean<ProductDB[]>();

    return products.map((p) => {
        const dto = mapProductToDTO(p);
        return {
            id: dto.id,
            regularPrice: dto.regularPrice,
            salePrice: dto.salePrice,
            effectivePrice: dto.effectivePrice,
            availableStock: dto.availableStock,
            installmentPromo: dto.installmentPromo,
            installmentPromoEndsAt: dto.installmentPromoEndsAt,
        };
    });
}
