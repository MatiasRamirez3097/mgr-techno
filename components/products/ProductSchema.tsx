import { ProductDTO } from "@/types/shared/product";
import { smartTitleCase, cleanMetaDescription } from "@/lib/utils/seoUtils";
import { getOptimizedImageUrl } from "@/lib/utils/imageUtils";

interface Props {
    product: ProductDTO;
    /** Nombre de la marca (el DTO trae sólo su id). Sin marca no se informa: inventarla confunde a Google. */
    brandName?: string;
    categoryName?: string;
}

/** Plazo de devolución de los Términos y condiciones ("30 días corridos desde la recepción"). */
const RETURN_DAYS = 30;

export function ProductSchema({ product, brandName, categoryName }: Props) {
    const formattedTitle = smartTitleCase(product.name);
    const cleanDesc = cleanMetaDescription(
        product.shortDescription || product.description,
        `Comprá ${formattedTitle} al mejor precio en MGR Techno con garantía y envíos a todo el país.`,
    );

    // Calcular imágenes válidas con URLs completas
    const rawImages = [product.image, ...(product.images || [])].filter(Boolean) as string[];
    const validImages = rawImages.map((img) => getOptimizedImageUrl(img, 1000));

    // Determinar precio efectivo real
    const actualPrice = product.effectivePrice ?? product.salePrice ?? product.regularPrice;

    // Determinar stock exacto (evitando el bug de 0 falso)
    const isInStock = Boolean(
        product.isAvailable !== false &&
        (typeof product.availableStock === "number" ? product.availableStock > 0 : true),
    );

    const productUrl = `https://mgrtechno.com.ar/productos/${product.slug}`;

    const schema: Record<string, any> = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: formattedTitle,
        description: cleanDesc,
        image: validImages.length > 0 ? validImages : undefined,
        sku: product.sku || product.id,
        mpn: product.mpn || undefined,
        gtin: product.gtin || undefined,
        category: categoryName || undefined,
        brand: brandName ? { "@type": "Brand", name: brandName } : undefined,
        offers: {
            "@type": "Offer",
            url: productUrl,
            priceCurrency: "ARS",
            price: actualPrice,
            priceValidUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
                .toISOString()
                .split("T")[0],
            itemCondition: product.isOutlet
                ? "https://schema.org/RefurbishedCondition"
                : "https://schema.org/NewCondition",
            availability: isInStock
                ? "https://schema.org/InStock"
                : "https://schema.org/OutOfStock",
            seller: {
                "@type": "Organization",
                name: "MGR Techno",
                url: "https://mgrtechno.com.ar",
            },
            hasMerchantReturnPolicy: {
                "@type": "MerchantReturnPolicy",
                applicableCountry: "AR",
                returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
                merchantReturnDays: RETURN_DAYS,
                returnMethod: "https://schema.org/ReturnByMail",
                merchantReturnLink: "https://mgrtechno.com.ar/cambios-y-devoluciones",
            },
        },
    };

    return (
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
    );
}
