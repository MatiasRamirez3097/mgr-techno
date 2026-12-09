import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models/Product";
import { BrandModel } from "@/models/Brand";
import { getFinalPrice } from "@/lib/pricing";
import { hasOwnProductImage } from "@/lib/utils/imageUtils";

export interface PostProduct {
    id: string;
    name: string;
    slug: string;
    brand: string | null;
    // Precio en efectivo (con la oferta, si tiene)
    price: number;
    // Precio normal, sólo si está en oferta
    regularPrice: number | null;
    imageUrl: string | null;
    categoryIds: string[];
    // Visible en la tienda (publicado y habilitado): si no, el link del DM no sirve
    visible: boolean;
}

interface ProductLean {
    _id: Types.ObjectId;
    name: string;
    slug: string;
    regularPrice: number;
    salePrice?: number | null;
    image?: string | null;
    categories?: Types.ObjectId[];
    brand?: Types.ObjectId | null;
    status?: string;
    isAvailable?: boolean;
}

/** Datos de los productos para armar un post, en el orden pedido (los que no existen se omiten) */
export async function loadPostProducts(productIds: string[]): Promise<PostProduct[]> {
    if (productIds.length === 0) return [];
    await connectDB();
    const products = await ProductModel.find(
        { _id: { $in: productIds } },
        { name: 1, slug: 1, regularPrice: 1, salePrice: 1, image: 1, categories: 1, brand: 1, status: 1, isAvailable: 1 },
    ).lean<ProductLean[]>();

    const brandIds = [...new Set(products.map((p) => p.brand?.toString()).filter(Boolean))];
    const brands = await BrandModel.find({ _id: { $in: brandIds } }, { name: 1 }).lean<
        { _id: Types.ObjectId; name: string }[]
    >();
    const brandNames = new Map(brands.map((b) => [b._id.toString(), b.name]));

    const byId = new Map(
        products.map((p) => {
            const price = getFinalPrice({ regularPrice: p.regularPrice, salePrice: p.salePrice ?? null });
            return [
                p._id.toString(),
                {
                    id: p._id.toString(),
                    name: p.name,
                    slug: p.slug,
                    brand: p.brand ? (brandNames.get(p.brand.toString()) ?? null) : null,
                    price,
                    regularPrice: price < p.regularPrice ? p.regularPrice : null,
                    imageUrl: hasOwnProductImage(p.image) ? p.image! : null,
                    categoryIds: (p.categories ?? []).map((c) => c.toString()),
                    visible: p.status === "publish" && p.isAvailable === true,
                } satisfies PostProduct,
            ];
        }),
    );
    return productIds.map((id) => byId.get(id)).filter((p): p is PostProduct => Boolean(p));
}
