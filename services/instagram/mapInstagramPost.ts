import type { Types } from "mongoose";
import type { InstagramPostDTO, InstagramPostKind } from "@/types/shared/instagram";

export interface InstagramPostDoc {
    _id: Types.ObjectId;
    mediaId: string;
    permalink?: string | null;
    kind: InstagramPostKind;
    format?: "post" | "story";
    productIds: Types.ObjectId[];
    dealDate?: string | null;
    caption?: string;
    keyword: string;
    publishedBy?: string | null;
    publishedAt: Date;
}

export function mapInstagramPost(doc: InstagramPostDoc, productNames: Map<string, string>): InstagramPostDTO {
    return {
        id: doc._id.toString(),
        mediaId: doc.mediaId,
        permalink: doc.permalink ?? null,
        kind: doc.kind,
        format: doc.format ?? "post",
        productNames: doc.productIds.map((id) => productNames.get(id.toString()) ?? "(producto eliminado)"),
        dealDate: doc.dealDate ?? null,
        caption: doc.caption ?? "",
        keyword: doc.keyword,
        publishedBy: doc.publishedBy ?? null,
        publishedAt: new Date(doc.publishedAt).toISOString(),
    };
}
