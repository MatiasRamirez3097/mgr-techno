import { Types } from "mongoose";
import { PurchaseModel } from "@/models/Purchase";

interface LotRef {
    purchaseId?: Types.ObjectId | null;
}

/** Alícuota de IVA de cada ítem de compra, por `compra:producto` (las compras se cargan sin IVA). */
export async function getPurchaseTaxRates(lots: LotRef[]): Promise<Map<string, number>> {
    const purchaseIds = [...new Set(lots.flatMap((l) => (l.purchaseId ? [l.purchaseId.toString()] : [])))];
    if (purchaseIds.length === 0) return new Map();
    const purchases = await PurchaseModel.find(
        { _id: { $in: purchaseIds.map((id) => new Types.ObjectId(id)) } },
        { "items.productId": 1, "items.taxRate": 1 },
    ).lean<{ _id: Types.ObjectId; items?: { productId: Types.ObjectId; taxRate?: number }[] }[]>();
    const rates = new Map<string, number>();
    for (const purchase of purchases) {
        for (const item of purchase.items ?? []) {
            if (typeof item.taxRate === "number") {
                rates.set(`${purchase._id.toString()}:${item.productId.toString()}`, item.taxRate);
            }
        }
    }
    return rates;
}
