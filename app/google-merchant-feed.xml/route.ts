export const revalidate = 3600;

import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models";
import { smartTitleCase, cleanMetaDescription } from "@/lib/utils/seoUtils";
import { getOptimizedImageUrl } from "@/lib/utils/imageUtils";
import {
    getFinalPrice,
    hasActiveInstallmentPromo,
    INSTALLMENT_PROMO_COUNT,
} from "@/lib/pricing";

// Promo de 3 cuotas sin interés: Google muestra las cuotas en el anuncio
// (g:installment) y la etiqueta permite armar una campaña sólo con esos productos.
// El feed se cachea una hora, así que una promo que termina puede seguir hasta entonces.
function installmentPromoTags(product: {
    regularPrice: number;
    salePrice?: number | null;
    installmentPromo?: boolean | null;
    installmentPromoEndsAt?: Date | null;
}) {
    if (!hasActiveInstallmentPromo(product)) return "";
    const amount = getFinalPrice(product) / INSTALLMENT_PROMO_COUNT;
    return `<g:installment><g:months>${INSTALLMENT_PROMO_COUNT}</g:months><g:amount>${amount.toFixed(2)} ARS</g:amount></g:installment>
    <g:custom_label_0>cuotas-sin-interes</g:custom_label_0>`;
}

export async function GET() {
    await connectDB();
    const products = await ProductModel.find({
        status: "publish",
        isAvailable: true,
        // Los Outlet (usados o con falla) no se publican en Google Merchant
        isOutlet: { $ne: true },
    })
        .populate("brand")
        .populate("categories", "name");

    const items = products
        .map((product) => {
            const price = Number(product.salePrice ?? product.regularPrice) || 0;
            const title = smartTitleCase(product.name);
            const desc = cleanMetaDescription(
                product.shortDescription || product.description,
                title,
            );
            const imageUrl = getOptimizedImageUrl(product.image, 1000);
            const additionalImages = (product.images || [])
                .filter(Boolean)
                .slice(0, 10)
                .map((img: string) => `<g:additional_image_link>${getOptimizedImageUrl(img, 1000)}</g:additional_image_link>`)
                .join("");
            // Sin marca cargada no se informa: poner la de la tienda hace que Google rechace o confunda el producto
            const brandName = (product.brand as unknown as { name?: string } | null)?.name?.trim() || undefined;
            const gtin = product.gtin?.trim();
            const mpn = product.mpn?.trim();
            // Google pide GTIN, o marca + MPN; si no hay ninguno, hay que avisarlo explícitamente
            const hasIdentifiers = Boolean(gtin || (brandName && mpn));
            const productType = ((product.categories || []) as unknown as ({ name?: string } | null)[])
                .map((c) => c?.name)
                .filter(Boolean)
                .join(" > ");
            // Peso y medidas cargados son los de la caja (los usa la cotización de envíos)
            const { length, width, height } = product.dimensions ?? {};
            const hasDimensions = Boolean(length && width && height);

            return `
<item>
    <g:id>${product._id}</g:id>
    ${gtin ? `<g:gtin>${gtin}</g:gtin>` : ""}
    <title><![CDATA[${title}]]></title>
    <description><![CDATA[${desc}]]></description>
    <link>https://mgrtechno.com.ar/productos/${product.slug}?utm_source=google&amp;utm_medium=shopping</link>
    <g:image_link>${imageUrl}</g:image_link>
    ${additionalImages}
    <g:condition>new</g:condition>
    <g:availability>${product.availableStock && product.availableStock > 0 ? "in_stock" : "out_of_stock"}</g:availability>
    <g:quantity_to_sell_on_facebook>${product.availableStock || 0}</g:quantity_to_sell_on_facebook>
    <g:price>${price.toFixed(2)} ARS</g:price>
    ${
        product.salePrice && product.salePrice < product.regularPrice
            ? `<g:sale_price>${Number(product.salePrice).toFixed(2)} ARS</g:sale_price>`
            : ""
    }
    ${installmentPromoTags(product)}
    ${brandName ? `<g:brand><![CDATA[${brandName}]]></g:brand>` : ""}
    ${mpn ? `<g:mpn><![CDATA[${mpn}]]></g:mpn>` : ""}
    ${hasIdentifiers ? "" : "<g:identifier_exists>no</g:identifier_exists>"}
    ${productType ? `<g:product_type><![CDATA[${productType}]]></g:product_type>` : ""}
    ${product.weight ? `<g:shipping_weight>${product.weight} kg</g:shipping_weight>` : ""}
    ${
        hasDimensions
            ? `<g:shipping_length>${length} cm</g:shipping_length><g:shipping_width>${width} cm</g:shipping_width><g:shipping_height>${height} cm</g:shipping_height>`
            : ""
    }
</item>`;
        })
        .join("");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>MGR Techno</title>
<link>https://mgrtechno.com.ar</link>
<description>Catálogo de productos MGR Techno</description>
${items}
</channel>
</rss>`;

    return new Response(xml, {
        headers: {
            "Content-Type": "application/xml; charset=utf-8",
        },
    });
}
