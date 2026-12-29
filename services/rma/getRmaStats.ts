import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { RMA_RESOLUTIONS, type RmaResolution, type RmaStatus } from "@/lib/rma/rma";
import { average, buildRateRows, countBy, daysBetween, median, sumSupplierCredits, type RateRow } from "@/lib/rma/rmaStats";
import { BrandModel } from "@/models/Brand";
import { InventoryItemModel } from "@/models/InventoryItem";
import { OrderModel } from "@/models/Order";
import { ProductModel } from "@/models/Product";
import { PurchaseModel } from "@/models/Purchase";
import { RmaCaseModel } from "@/models/RmaCase";
import { getSalesByProduct } from "@/services/inventory/getSalesByProduct";

// Resoluciones que no son una falla del equipo: no cuentan para la tasa de falla
const NOT_A_FAILURE: RmaResolution[] = ["no_fault", "rejected"];

type CaseDoc = {
    _id: Types.ObjectId;
    status: RmaStatus;
    productId?: Types.ObjectId | null;
    inventoryItemId?: Types.ObjectId | null;
    resolution?: RmaResolution | null;
    unitDestination?: string | null;
    replacementOrderId?: Types.ObjectId | null;
    createdAt: Date;
    receivedAt?: Date | null;
    resolvedAt?: Date | null;
    supplierShipments?: {
        supplierId?: Types.ObjectId | null;
        supplierName: string;
        sentAt: Date;
        returnedAt?: Date | null;
        outcome?: string | null;
        creditAmount?: number | null;
        creditCurrency?: "ARS" | "USD";
        creditExchangeRate?: number | null;
    }[];
};

export interface RmaStats {
    months: number;
    since: string;
    totals: { cases: number; failures: number; cancelled: number; open: number; fromStore: number };
    resolutions: { resolution: RmaResolution; count: number }[];
    time: {
        // Días desde que se abrió el caso hasta que se resolvió
        avgDaysToResolve: number | null;
        medianDaysToResolve: number | null;
        // Días desde que llegó el equipo hasta que se resolvió
        medianDaysInShop: number | null;
        // Días que el equipo estuvo en el proveedor (envíos que ya volvieron)
        medianDaysAtSupplier: number | null;
    };
    byProduct: RateRow[];
    byBrand: RateRow[];
    bySupplier: RateRow[];
    cost: {
        // Costo (sin IVA) de las unidades entregadas como reemplazo
        replacementsCost: number;
        replacements: number;
        // Costo de las unidades que quedaron defectuosas en el local
        defectiveCost: number;
        defective: number;
        // Lo que devolvió el proveedor
        supplierCredits: number;
        supplierReplacements: number;
        // Casos resueltos con devolución del dinero o nota de crédito al cliente (el monto no se registra)
        refundsToCustomers: number;
    };
}

const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

/**
 * Estadísticas de garantías de los casos abiertos en los últimos `months` meses: tasa de falla
 * por producto, marca y proveedor (casos sobre unidades vendidas/compradas en el mismo período),
 * tiempos de resolución y costo.
 */
export async function getRmaStats(months: number, now = new Date()): Promise<RmaStats> {
    await connectDB();
    const since = new Date(now);
    since.setMonth(since.getMonth() - months);

    const cases = await RmaCaseModel.find({ createdAt: { $gte: since } })
        .select(
            "status origin productId inventoryItemId resolution unitDestination replacementOrderId createdAt receivedAt resolvedAt supplierShipments",
        )
        .lean<(CaseDoc & { origin?: string })[]>();

    const failures = cases.filter(
        (c) => c.status !== "cancelled" && !(c.resolution && NOT_A_FAILURE.includes(c.resolution)),
    );

    // Producto → marca, y unidad → proveedor de su compra
    const productIds = [...new Set(failures.map((c) => c.productId && String(c.productId)).filter(Boolean))] as string[];
    const unitIds = [
        ...new Set(
            cases
                .flatMap((c) => [c.inventoryItemId])
                .filter(Boolean)
                .map(String),
        ),
    ];
    const replacementOrderIds = cases.map((c) => c.replacementOrderId).filter(Boolean) as Types.ObjectId[];

    const [products, units, sales, replacementOrders, purchasesInPeriod] = await Promise.all([
        ProductModel.find({ _id: { $in: productIds } })
            .select("name brand")
            .lean<{ _id: Types.ObjectId; name: string; brand?: Types.ObjectId | null }[]>(),
        InventoryItemModel.find({ _id: { $in: unitIds } })
            .select("purchaseId unitCost")
            .lean<{ _id: Types.ObjectId; purchaseId?: Types.ObjectId | null; unitCost?: number | null }[]>(),
        getSalesByProduct(since, since),
        replacementOrderIds.length
            ? OrderModel.find({ _id: { $in: replacementOrderIds }, status: { $nin: ["cancelled", "refunded", "failed"] } })
                  .select("items.allocations.inventoryItemId")
                  .lean<{ items?: { allocations?: { inventoryItemId: Types.ObjectId }[] }[] }[]>()
            : Promise.resolve([]),
        PurchaseModel.find({ receivedAt: { $gte: since } })
            .select("supplierId supplierName items.receivedQuantity")
            .lean<
                { supplierId?: Types.ObjectId; supplierName?: string; items?: { receivedQuantity?: number }[] }[]
            >(),
    ]);

    const unitPurchaseIds = [...new Set(units.map((u) => u.purchaseId && String(u.purchaseId)).filter(Boolean))] as string[];
    const brandIds = [...new Set(products.map((p) => p.brand && String(p.brand)).filter(Boolean))] as string[];
    const replacementUnitIds = replacementOrders.flatMap((o) =>
        (o.items ?? []).flatMap((i) => (i.allocations ?? []).map((a) => a.inventoryItemId)),
    );

    const [unitPurchases, brands, replacementUnits] = await Promise.all([
        PurchaseModel.find({ _id: { $in: unitPurchaseIds } })
            .select("supplierId supplierName")
            .lean<{ _id: Types.ObjectId; supplierId?: Types.ObjectId; supplierName?: string }[]>(),
        BrandModel.find({ _id: { $in: brandIds } }).select("name").lean<{ _id: Types.ObjectId; name: string }[]>(),
        replacementUnitIds.length
            ? InventoryItemModel.find({ _id: { $in: replacementUnitIds } })
                  .select("unitCost quantity")
                  .lean<{ unitCost?: number | null; quantity?: number }[]>()
            : Promise.resolve([]),
    ]);

    // --- Por producto
    const productById = new Map(products.map((p) => [String(p._id), p]));
    const productNames = new Map(products.map((p) => [String(p._id), p.name]));
    const soldByProduct = new Map([...sales.entries()].map(([id, s]) => [id, s.units]));
    const byProduct = buildRateRows(
        countBy(failures, (c) => c.productId && String(c.productId)),
        soldByProduct,
        productNames,
    );

    // --- Por marca (vendidas: suma de los productos de la marca)
    const brandOf = (productId: string) => {
        const b = productById.get(productId)?.brand;
        return b ? String(b) : null;
    };
    const soldByBrand = new Map<string, number>();
    if (brandIds.length) {
        const brandProducts = await ProductModel.find({ brand: { $in: brandIds } })
            .select("brand")
            .lean<{ _id: Types.ObjectId; brand: Types.ObjectId }[]>();
        for (const p of brandProducts) {
            const units = soldByProduct.get(String(p._id)) ?? 0;
            soldByBrand.set(String(p.brand), (soldByBrand.get(String(p.brand)) ?? 0) + units);
        }
    }
    const byBrand = buildRateRows(
        countBy(failures, (c) => (c.productId ? brandOf(String(c.productId)) : null)),
        soldByBrand,
        new Map(brands.map((b) => [String(b._id), b.name])),
    );

    // --- Por proveedor (compradas: unidades recibidas de ese proveedor en el período)
    const unitById = new Map(units.map((u) => [String(u._id), u]));
    const purchaseById = new Map(unitPurchases.map((p) => [String(p._id), p]));
    const supplierKey = (p?: { supplierId?: Types.ObjectId; supplierName?: string }) =>
        p ? (p.supplierId ? String(p.supplierId) : p.supplierName ? `name:${p.supplierName}` : null) : null;
    const supplierNames = new Map<string, string>();
    const boughtBySupplier = new Map<string, number>();
    for (const p of [...purchasesInPeriod, ...unitPurchases]) {
        const key = supplierKey(p);
        if (key && p.supplierName) supplierNames.set(key, p.supplierName);
    }
    for (const p of purchasesInPeriod) {
        const key = supplierKey(p);
        if (!key) continue;
        const received = (p.items ?? []).reduce((sum, i) => sum + (i.receivedQuantity ?? 0), 0);
        boughtBySupplier.set(key, (boughtBySupplier.get(key) ?? 0) + received);
    }
    const bySupplier = buildRateRows(
        countBy(failures, (c) => {
            const unit = c.inventoryItemId ? unitById.get(String(c.inventoryItemId)) : undefined;
            return supplierKey(unit?.purchaseId ? purchaseById.get(String(unit.purchaseId)) : undefined);
        }),
        boughtBySupplier,
        supplierNames,
    );

    // --- Tiempos
    const resolved = cases.filter((c) => c.resolvedAt);
    const toResolve = resolved.map((c) => daysBetween(c.createdAt, c.resolvedAt!));
    const inShop = resolved.filter((c) => c.receivedAt).map((c) => daysBetween(c.receivedAt!, c.resolvedAt!));
    const shipments = cases.flatMap((c) => c.supplierShipments ?? []);
    const atSupplier = shipments.filter((s) => s.returnedAt).map((s) => daysBetween(s.sentAt, s.returnedAt!));

    // --- Costo
    const defectiveCases = cases.filter((c) => c.unitDestination === "defective" && c.inventoryItemId);
    const defectiveCost = defectiveCases.reduce(
        (sum, c) => sum + (unitById.get(String(c.inventoryItemId))?.unitCost ?? 0),
        0,
    );
    const replacementsCost = replacementUnits.reduce((sum, u) => sum + (u.unitCost ?? 0) * (u.quantity ?? 1), 0);

    return {
        months,
        since: since.toISOString(),
        totals: {
            cases: cases.length,
            failures: failures.length,
            cancelled: cases.filter((c) => c.status === "cancelled").length,
            open: cases.filter((c) => !["resolved", "closed", "cancelled"].includes(c.status)).length,
            fromStore: cases.filter((c) => c.origin === "store").length,
        },
        resolutions: RMA_RESOLUTIONS.map((resolution) => ({
            resolution,
            count: cases.filter((c) => c.resolution === resolution).length,
        })).filter((r) => r.count > 0),
        time: {
            avgDaysToResolve: round1(average(toResolve)),
            medianDaysToResolve: round1(median(toResolve)),
            medianDaysInShop: round1(median(inShop)),
            medianDaysAtSupplier: round1(median(atSupplier)),
        },
        byProduct,
        byBrand,
        bySupplier,
        cost: {
            replacementsCost: Math.round(replacementsCost),
            replacements: replacementUnits.length,
            defectiveCost: Math.round(defectiveCost),
            defective: defectiveCases.length,
            supplierCredits: Math.round(sumSupplierCredits(shipments)),
            supplierReplacements: shipments.filter((s) => s.outcome === "replaced").length,
            refundsToCustomers: cases.filter((c) => c.resolution === "refunded" || c.resolution === "credit_note").length,
        },
    };
}
