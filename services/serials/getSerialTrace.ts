import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { InventoryItemModel } from "@/models/InventoryItem";
import { OrderModel } from "@/models/Order";
import { PurchaseModel } from "@/models/Purchase";
import { SerialEventModel } from "@/models/SerialEvent";
import type { SerialEventType } from "@/lib/inventory/serial";
import type { SerialStatus, SerialTraceDTO } from "@/types/shared/serial";
import { computeSupplierWarranty, computeWarranty, resolveSupplierWarrantyMonths } from "@/lib/inventory/warranty";
import { LOT_COST_FIELDS, replacementCost, type LotCost } from "@/lib/inventory/lotCost";
import { getUsdExchangeRate } from "@/services/exchangeRates/getUsdExchangeRate";
import { SupplierModel } from "@/models/Supplier";
import { getWarrantySettings } from "@/services/settings/getWarrantySettings";

type LeanItem = LotCost & {
    _id: unknown;
    serialNumber: string;
    status: SerialStatus;
    defectDescription?: string;
    createdAt: Date;
    purchaseId?: unknown;
    saleId?: unknown;
    productId: { _id: unknown; name?: string; sku?: string; images?: string[]; warrantyMonths?: number | null } | null;
};

type LeanPurchase = {
    _id: unknown;
    supplierId?: unknown;
    supplierName?: string;
    receivedAt?: Date | null;
    document?: { type?: string; number?: string };
    items?: { productId?: unknown; warrantyMonths?: number | null }[];
};

type LeanOrder = {
    _id: unknown;
    createdAt: Date;
    datePaid?: Date | null;
    status: string;
    source: string;
    total: number;
    customerId?: unknown;
    customerEmail?: string;
    billing?: { firstName?: string; lastName?: string; phone?: string; document?: { number?: string; documentType?: string } };
    vouchers?: {
        type: string;
        number: string;
        url?: string;
        status?: string;
        fiscalData?: { fiscalType?: string; fiscalNumber?: string; fiscalPointOfSale?: number };
    }[];
};

type LeanEvent = {
    _id: unknown;
    type: SerialEventType;
    at: Date;
    actor?: string;
    note?: string;
    orderId?: unknown;
    purchaseId?: unknown;
    rmaId?: unknown;
    reconstructed?: boolean;
};

const VOUCHER_LABELS: Record<string, string> = {
    non_fiscal_receipt: "Comprobante",
    fiscal_invoice: "Factura",
    credit_note: "Nota de crédito",
    debit_note: "Nota de débito",
};

function voucherLabel(v: NonNullable<LeanOrder["vouchers"]>[number]) {
    const base = VOUCHER_LABELS[v.type] ?? v.type;
    const fiscal = v.fiscalData;
    if (fiscal?.fiscalNumber) {
        const pos = fiscal.fiscalPointOfSale ? `${String(fiscal.fiscalPointOfSale).padStart(4, "0")}-` : "";
        return `${base} ${fiscal.fiscalType ?? ""} ${pos}${fiscal.fiscalNumber}`.replace(/\s+/g, " ");
    }
    return `${base} ${v.number}`;
}

/** Ficha completa de una unidad con serial: producto, compra, venta y línea de tiempo. */
export async function getSerialTrace(inventoryItemId: string): Promise<SerialTraceDTO | null> {
    if (!isValidObjectId(inventoryItemId)) return null;
    await connectDB();

    const item = await InventoryItemModel.findById(inventoryItemId)
        .select(`serialNumber status defectDescription createdAt purchaseId saleId productId ${LOT_COST_FIELDS}`)
        .populate("productId", "name sku images warrantyMonths")
        .lean<LeanItem | null>();
    if (!item || !item.serialNumber) return null;

    const [purchase, order, events, warrantySettings] = await Promise.all([
        item.purchaseId
            ? PurchaseModel.findById(item.purchaseId)
                  .select("supplierId supplierName receivedAt document items.productId items.warrantyMonths")
                  .lean<LeanPurchase | null>()
            : null,
        item.saleId
            ? OrderModel.findById(item.saleId)
                  .select("createdAt datePaid status source total customerId customerEmail billing vouchers")
                  .lean<LeanOrder | null>()
            : null,
        SerialEventModel.find({ inventoryItemId: item._id }).sort({ at: 1, _id: 1 }).lean<LeanEvent[]>(),
        getWarrantySettings(),
    ]);

    const usdCost =
        item.costCurrency === "USD" && item.originalUnitCost
            ? {
                  amount: item.originalUnitCost,
                  exchangeRate: item.costExchangeRate ?? null,
                  today: replacementCost(item, (await getUsdExchangeRate())?.rate),
              }
            : null;

    const supplier = purchase?.supplierId
        ? await SupplierModel.findById(purchase.supplierId)
              .select("warrantyMonths")
              .lean<{ warrantyMonths?: number | null } | null>()
        : null;
    const supplierMonths = resolveSupplierWarrantyMonths(purchase?.items, item.productId, supplier?.warrantyMonths);
    const supplierWarranty =
        purchase?.receivedAt && supplierMonths
            ? { ...computeSupplierWarranty(purchase.receivedAt, supplierMonths.months), source: supplierMonths.source }
            : null;

    // La garantía corre desde el pago (o el alta del pedido); sólo si sigue vendido
    const warranty =
        order && item.status === "sold"
            ? computeWarranty(
                  order.datePaid ?? order.createdAt,
                  item.productId?.warrantyMonths,
                  warrantySettings.defaultWarrantyMonths,
              )
            : null;

    const billing = order?.billing;
    const customerName = [billing?.firstName, billing?.lastName].filter(Boolean).join(" ") || order?.customerEmail || "Cliente";

    return {
        id: String(item._id),
        serialNumber: item.serialNumber,
        status: item.status,
        defectDescription: item.defectDescription ?? null,
        unitCost: item.unitCost ?? null,
        receivedAt: item.createdAt.toISOString(),
        product: {
            id: String(item.productId?._id ?? ""),
            name: item.productId?.name ?? "Producto eliminado",
            sku: item.productId?.sku ?? null,
            image: item.productId?.images?.[0] ?? null,
        },
        purchase: purchase
            ? {
                  id: String(purchase._id),
                  supplierName: purchase.supplierName ?? "",
                  receivedAt: purchase.receivedAt ? purchase.receivedAt.toISOString() : null,
                  documentType: purchase.document?.type ?? null,
                  documentNumber: purchase.document?.number ?? null,
                  unitCost: item.unitCost ?? null,
                  usdCost,
                  supplierId: purchase.supplierId ? String(purchase.supplierId) : null,
                  supplierWarranty: supplierWarranty
                      ? { ...supplierWarranty, expiresAt: supplierWarranty.expiresAt.toISOString() }
                      : null,
              }
            : null,
        order: order
            ? {
                  id: String(order._id),
                  createdAt: order.createdAt.toISOString(),
                  status: order.status,
                  source: order.source,
                  total: order.total,
                  customerId: order.customerId ? String(order.customerId) : null,
                  customerName,
                  customerDocument: billing?.document?.number
                      ? `${billing.document.documentType ?? ""} ${billing.document.number}`.trim()
                      : null,
                  customerEmail: order.customerEmail ?? null,
                  customerPhone: billing?.phone ?? null,
                  invoices: (order.vouchers ?? [])
                      .filter((v) => v.status !== "cancelled")
                      .map((v) => ({ type: v.type, number: voucherLabel(v), url: v.url ?? null })),
              }
            : null,
        warranty: warranty
            ? {
                  ...warranty,
                  startsAt: warranty.startsAt.toISOString(),
                  expiresAt: warranty.expiresAt.toISOString(),
              }
            : null,
        events: events.map((e) => ({
            id: String(e._id),
            type: e.type,
            at: e.at.toISOString(),
            actor: e.actor ?? "",
            note: e.note ?? "",
            orderId: e.orderId ? String(e.orderId) : null,
            purchaseId: e.purchaseId ? String(e.purchaseId) : null,
            rmaId: e.rmaId ? String(e.rmaId) : null,
            reconstructed: Boolean(e.reconstructed),
        })),
    };
}
