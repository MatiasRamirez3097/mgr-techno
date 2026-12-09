import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { InstagramPostModel } from "@/models/InstagramPost";
import { ProductModel } from "@/models/Product";
import type { InstagramPostDTO } from "@/types/shared/instagram";
import { mapInstagramPost, type InstagramPostDoc } from "./mapInstagramPost";

/** Últimas publicaciones hechas desde el admin */
export async function listInstagramPosts(limit = 20): Promise<InstagramPostDTO[]> {
    await connectDB();
    const posts = await InstagramPostModel.find({}).sort({ publishedAt: -1 }).limit(limit).lean<InstagramPostDoc[]>();
    const ids = [...new Set(posts.flatMap((p) => p.productIds.map((id) => id.toString())))];
    const products = await ProductModel.find({ _id: { $in: ids } }, { name: 1 }).lean<
        { _id: Types.ObjectId; name: string }[]
    >();
    const names = new Map(products.map((p) => [p._id.toString(), p.name]));
    return posts.map((p) => mapInstagramPost(p, names));
}
