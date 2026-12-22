import type { ProductFormState } from "@/types/admin/productForm";

interface Params {
    form: ProductFormState;
    image: string;
    images: string[];
}

export function buildProductPayload({ form, image, images }: Params) {
    const isBundle = form.type === "bundle";
    const cleanBundleItems = isBundle
        ? (form.bundleItems || []).map((item) => ({
              productId: item.productId,
              quantity: Math.max(1, Number(item.quantity) || 1),
          }))
        : [];
    const bundleItemsCount = cleanBundleItems.reduce(
        (acc, item) => acc + item.quantity,
        0,
    );

    return {
        type: form.type || "simple",
        bundleItems: cleanBundleItems,
        bundleItemsCount,
        name: form.name,
        sku: form.sku != "" ? form.sku : undefined,
        mpn: form.mpn != "" ? form.mpn : undefined,
        gtin: form.gtin != "" ? form.gtin : undefined,
        brand: form.brand != "" ? form.brand : undefined,
        status: form.status,

        description: form.description,
        shortDescription: form.shortDescription,

        regularPrice: Number(form.regularPrice) || 0,

        salePrice:
            Number(form.salePrice) > 0 ? Number(form.salePrice) : undefined,

        hasSerialNumber: isBundle
            ? false
            : form.manageStock
              ? form.hasSerialNumber
              : false,

        manageStock: form.manageStock,

        // "" = garantía por defecto de la configuración
        warrantyMonths: form.warrantyMonths === "" ? null : Number(form.warrantyMonths),

        weight: Number(form.weight) || undefined,

        dimensions: {
            length: Number(form.length) || undefined,
            width: Number(form.width) || undefined,
            height: Number(form.height) || undefined,
        },

        categories: form.categories,

        attributes: (form.attributes || []).filter((attr) => {
            if (!attr.key || !attr.label) return false;
            if (attr.value === undefined || attr.value === null || attr.value === "") return false;
            if (Array.isArray(attr.value) && attr.value.length === 0) return false;
            return true;
        }),

        image: image || undefined,

        images,

        taxRate: Number(form.taxRate),

        hasFreeShipping: form.hasFreeShipping,
        installmentPromo: form.installmentPromo,
        installmentPromoEndsAt: form.installmentPromo
            ? form.installmentPromoEndsAt || null
            : null,
        shippingSize: form.shippingSize,
    };
}
