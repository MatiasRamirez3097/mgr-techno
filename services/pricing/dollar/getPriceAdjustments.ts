import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { PriceAdjustmentModel } from "@/models/PriceAdjustment";
import type { PriceAdjustmentDTO } from "@/types/shared/dollarAdjustment";

/** Últimos ajustes de precios por dólar aplicados. */
export async function getPriceAdjustments(limit = 10): Promise<PriceAdjustmentDTO[]> {
    await connectDB();
    const docs = await PriceAdjustmentModel.find(
        {},
        { rate: 1, rateDate: 1, actor: 1, createdAt: 1, undoneAt: 1, undoneBy: 1, "items.undo": 1 },
    )
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean<
            {
                _id: Types.ObjectId;
                rate: number;
                rateDate: string;
                actor?: string;
                createdAt: Date;
                undoneAt?: Date | null;
                undoneBy?: string;
                items: { undo?: string | null }[];
            }[]
        >();
    return docs.map((d) => ({
        id: d._id.toString(),
        createdAt: new Date(d.createdAt).toISOString(),
        rate: d.rate,
        rateDate: d.rateDate,
        actor: d.actor ?? "",
        count: d.items.length,
        undoneAt: d.undoneAt ? new Date(d.undoneAt).toISOString() : null,
        undoneBy: d.undoneBy ?? "",
        undoSkipped: d.items.filter((i) => i.undo === "skipped").length,
    }));
}
