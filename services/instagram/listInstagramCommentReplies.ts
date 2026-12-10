import { connectDB } from "@/lib/mongodb";
import { InstagramCommentReplyModel } from "@/models/InstagramCommentReply";
import type { InstagramCommentReplyDTO } from "@/types/shared/instagram";

interface ReplyLean {
    _id: { toString(): string };
    username?: string;
    source?: InstagramCommentReplyDTO["source"];
    text?: string;
    status: InstagramCommentReplyDTO["status"];
    reason?: string | null;
    publicReplyError?: string | null;
    createdAt: Date;
}

/**
 * Últimos comentarios que tenían la palabra o que se intentaron responder. Los que no tenían la
 * palabra no se listan: son la mayoría y no dicen nada.
 */
export async function listInstagramCommentReplies(limit = 30): Promise<InstagramCommentReplyDTO[]> {
    await connectDB();
    const rows = await InstagramCommentReplyModel.find(
        { reason: { $nin: ["No tiene la palabra"] } },
        { username: 1, source: 1, text: 1, status: 1, reason: 1, publicReplyError: 1, createdAt: 1 },
    )
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean<ReplyLean[]>();
    return rows.map((r) => ({
        id: r._id.toString(),
        username: r.username ?? "",
        source: r.source ?? "comment",
        text: r.text ?? "",
        status: r.status,
        reason: r.reason ?? null,
        publicReplyError: r.publicReplyError ?? null,
        createdAt: new Date(r.createdAt).toISOString(),
    }));
}
