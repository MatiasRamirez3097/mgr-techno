import type { MarginStatus } from "@/lib/priceReview";
import type { DollarAutomation, PricePair } from "@/lib/dollarAdjustment";

export interface DollarAdjustmentRow {
    productId: string;
    name: string;
    sku: string;
    image: string | null;
    isBundle: boolean;
    current: PricePair;
    next: PricePair;
    // Precio de venta (oferta si tiene) antes y después, y la variación
    currentPrice: number;
    nextPrice: number;
    change: number;
    // Dólar del precio base y cuándo se puso
    baseRate: number;
    baseAt: string;
    // Margen sobre el mejor costo con stock de los distribuidores, con el precio nuevo
    margin: number | null;
    marginStatus: MarginStatus;
}

export interface DollarAdjustmentPreview {
    // Dólar de las 17 hs con el que se calcula (null = no se pudo obtener)
    rate: number | null;
    rateDate: string | null;
    // Productos que participan, y los que no se pueden ajustar ahora con el motivo
    participants: number;
    rows: DollarAdjustmentRow[];
    skipped: { productId: string; name: string; reason: string }[];
}

export interface PriceAdjustmentDTO {
    id: string;
    createdAt: string;
    rate: number;
    rateDate: string;
    actor: string;
    count: number;
    undoneAt: string | null;
    undoneBy: string;
    // Precios que no se deshicieron porque se tocaron después
    undoSkipped: number;
}

export interface DollarAdjustmentSettings {
    general: boolean;
    automation: DollarAutomation;
    categories: { id: string; name: string; depth: number; parentId: string | null; dollarAdjust: boolean | null }[];
    products: { id: string; name: string; dollarAdjust: boolean }[];
}
