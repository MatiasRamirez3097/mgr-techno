import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { OrderModel } from "@/models/Order";
import { InstagramLinkModel } from "@/models/InstagramLink";
import { isValidLinkCode } from "@/lib/instagram/shortLinks";

/**
 * Asocia un pedido web al link del DM de Instagram que abrió quien compró (cookie de atribución).
 * No toca pedidos que ya tienen una atribución. Devuelve si se asoció.
 */
export async function attributeOrderToInstagram(orderId: string, code: string): Promise<boolean> {
    if (!isValidLinkCode(code)) return false;
    await connectDB();
    const link = await InstagramLinkModel.findOne({ code }, { post: 1, product: 1 }).lean<{
        _id: Types.ObjectId;
        post: Types.ObjectId;
        product?: Types.ObjectId | null;
    } | null>();
    if (!link) return false;
    const { modifiedCount } = await OrderModel.updateOne(
        { _id: orderId, instagram: { $exists: false } },
        { $set: { instagram: { link: link._id, code, post: link.post, product: link.product ?? null } } },
    );
    return modifiedCount > 0;
}
