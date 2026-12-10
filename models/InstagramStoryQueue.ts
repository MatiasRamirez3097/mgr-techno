import { Schema, model, models } from "mongoose";

/**
 * Historia de una oferta del día programada para una hora. El cron de historias publica las que
 * ya les llegó la hora, de a una.
 */
const InstagramStoryQueueSchema = new Schema(
    {
        product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
        // Tanda de ofertas del día (YYYY-MM-DD): si la oferta terminó, la historia no sale
        dealDate: { type: String, required: true, index: true },
        scheduledAt: { type: Date, required: true },
        // pending → publishing → published | failed; cancelled si se canceló o la oferta terminó
        status: {
            type: String,
            enum: ["pending", "publishing", "published", "failed", "cancelled"],
            default: "pending",
        },
        // auto = la programó el cron; si no, el email del admin
        scheduledBy: { type: String, default: null },
        post: { type: Schema.Types.ObjectId, ref: "InstagramPost", default: null },
        error: { type: String, default: null },
        attemptedAt: { type: Date, default: null },
        publishedAt: { type: Date, default: null },
    },
    { timestamps: true },
);

InstagramStoryQueueSchema.index({ status: 1, scheduledAt: 1 });

export const InstagramStoryQueueModel =
    models.InstagramStoryQueue || model("InstagramStoryQueue", InstagramStoryQueueSchema, "instagram_story_queue");
