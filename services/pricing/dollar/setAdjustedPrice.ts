import type { Types } from "mongoose";
import type { PricePair } from "@/lib/dollarAdjustment";
import { BusinessError } from "@/lib/errors/BusinessError";
import { ProductModel } from "@/models/Product";
import { updateProductQuickFields } from "@/services/products/updateProductById";

/**
 * Pone un precio ajustado por dólar sin cambiar el precio base. Si baja un componente y algún
 * combo publicado quedaría más barato por separado (se despublicaría), no lo cambia y avisa.
 */
export async function setAdjustedPrice(productId: string, isBundle: boolean, current: PricePair, next: PricePair) {
    if (!isBundle && next.regularPrice < current.regularPrice) {
        const bundles = await ProductModel.find(
            { type: "bundle", status: "publish", "bundleItems.productId": productId, salePrice: { $gt: 0 } },
            { name: 1, salePrice: 1, bundleItems: 1 },
        ).lean<{ name: string; salePrice: number; bundleItems: { productId: Types.ObjectId; quantity: number }[] }[]>();
        if (bundles.length > 0) {
            const components = await ProductModel.find(
                { _id: { $in: bundles.flatMap((b) => b.bundleItems.map((i) => i.productId)) } },
                { regularPrice: 1 },
            ).lean<{ _id: Types.ObjectId; regularPrice: number }[]>();
            const prices = new Map(components.map((c) => [c._id.toString(), c.regularPrice]));
            prices.set(productId, next.regularPrice);
            const broken = bundles.find(
                (b) =>
                    b.bundleItems.reduce((sum, i) => sum + (prices.get(String(i.productId)) ?? 0) * i.quantity, 0) <=
                    b.salePrice,
            );
            if (broken) {
                throw new BusinessError(`El combo "${broken.name}" quedaría sin descuento: ajustalo primero`);
            }
        }
    }
    await updateProductQuickFields(
        productId,
        isBundle ? { salePrice: next.salePrice } : { regularPrice: next.regularPrice, salePrice: next.salePrice },
        { keepDollarBase: true },
    );
}
