export type ProductAttributeDTO = {
    key: string;
    label: string;
    value: string | number | boolean | string[];
    unit?: string;
};

export type BundleItemDTO = {
    productId: string;
    quantity: number;
    name?: string;
    slug?: string;
    sku?: string;
    image?: string;
    regularPrice?: number;
    availableStock?: number;
    attributes?: ProductAttributeDTO[];
};

export type ProductDTO = {
    id: string;
    type?: "simple" | "bundle";
    bundleItemsCount?: number;
    bundleItems?: BundleItemDTO[];
    attributes?: ProductAttributeDTO[];
    categories: string[];
    image: string;
    images: string[];
    name: string;
    taxRate: number | null;
    effectivePrice: number;
    regularPrice: number;
    salePrice: number | null;
    description: string;
    shortDescription: string;
    hasSerialNumber: boolean;
    availableStock: number | undefined;
    reservedStock: number | undefined;
    totalStock: number | undefined;
    slug: string;
    sku: string;
    mpn: string;
    gtin: string;
    status: "publish" | "draft" | "private" | "pending_review";
    weight: number;
    // Garantía al cliente en meses; null = la de la configuración
    warrantyMonths: number | null;
    dimensions: {
        height: number;
        length: number;
        width: number;
    };
    brand: string;
    featured: boolean;
    isAvailable: boolean;
    isOutlet: boolean;
    hasFreeShipping: boolean;
    shippingSize: string;
    manageStock?: boolean;
    stockQuantity?: number | string;
};

export type GetProductsResponse = {
    products: ProductDTO[];
    totalPages: number;
    total: number;
};

export type AvailableAttributeOption = {
    value: string;
    displayValue: string;
    count: number;
};

export type AvailableAttributeFacet = {
    key: string;
    label: string;
    unit?: string;
    options: AvailableAttributeOption[];
};

export type ProductFilters = {
    onSale?: boolean;
    categoryId?: string;
    category?: string;
    search?: string;
    page?: number;
    perPage?: number;
    orderby?: string;
    adminView?: boolean;
    limit?: number;
    status?: "publish" | "private" | "draft" | "pending_review";
    stock?: "in_stock" | "out_of_stock" | "all" | string;
    quality?: "optimal" | "warnings" | "critical" | "missing_attributes" | "all" | string;
    attributeFilters?: Record<string, string[]>;
};

export type ProductOrderBy =
    | "newest"
    | "oldest"
    | "price-asc"
    | "price-desc"
    | "name-asc"
    | "name-desc";
