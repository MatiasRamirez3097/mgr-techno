import { Schema, model, models } from "mongoose";

/**
 * Link corto de un DM de Instagram (/ig/<código>): uno por destino y por DM, así se sabe quién
 * abrió qué. `/ig/<código>` suma el clic y redirige a `targetPath` con las UTM.
 */
const InstagramLinkSchema = new Schema(
    {
        code: { type: String, required: true, unique: true },
        // Ruta de la tienda, sin UTM (/productos/<slug> u /ofertas-del-dia)
        targetPath: { type: String, required: true },
        // null = link a todas las ofertas del día
        product: { type: Schema.Types.ObjectId, ref: "Product", default: null },
        post: { type: Schema.Types.ObjectId, ref: "InstagramPost", required: true, index: true },
        // Comentario que se respondió con este link
        commentId: { type: String, required: true, index: true },
        fromId: { type: String, default: null },
        username: { type: String, default: "" },
        // Clics de personas (no se cuentan las vistas previas de Instagram ni otros bots)
        clicks: { type: Number, default: 0 },
        // Sin default: $min lo completa con el primer clic
        firstClickAt: { type: Date },
        lastClickAt: { type: Date },
    },
    { timestamps: true },
);

export const InstagramLinkModel =
    models.InstagramLink || model("InstagramLink", InstagramLinkSchema, "instagram_links");
