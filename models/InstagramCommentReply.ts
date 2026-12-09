import { Schema, model, models } from "mongoose";

/**
 * Comentario recibido por el webhook de Instagram y qué se hizo con él. El id del comentario es
 * único: Meta reintenta los avisos hasta 36 h y así no se responde dos veces.
 */
const InstagramCommentReplySchema = new Schema(
    {
        commentId: { type: String, required: true, unique: true },
        mediaId: { type: String, default: null, index: true },
        fromId: { type: String, default: null },
        username: { type: String, default: "" },
        text: { type: String, default: "" },
        post: { type: Schema.Types.ObjectId, ref: "InstagramPost", default: null },
        // processing → sent | skipped | failed
        status: { type: String, enum: ["processing", "sent", "skipped", "failed"], default: "processing" },
        // Por qué no se respondió (skipped) o qué falló (failed)
        reason: { type: String, default: null },
        messageId: { type: String, default: null },
        publicReplyId: { type: String, default: null },
        publicReplyError: { type: String, default: null },
    },
    { timestamps: true },
);

InstagramCommentReplySchema.index({ createdAt: -1 });
InstagramCommentReplySchema.index({ fromId: 1, mediaId: 1, status: 1 });

export const InstagramCommentReplyModel =
    models.InstagramCommentReply ||
    model("InstagramCommentReply", InstagramCommentReplySchema, "instagram_comment_replies");
