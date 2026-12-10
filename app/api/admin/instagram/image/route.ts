import { NextRequest, NextResponse } from "next/server";
import { renderPostImage } from "@/lib/instagram/postImage";
import { getInstagramSettings } from "@/services/instagram/getInstagramSettings";
import { loadPostProducts } from "@/services/instagram/loadPostProducts";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

// Vista previa de la imagen de un post o historia (PNG): ?productId=…&variant=product|daily_deal&format=post|story
export async function GET(req: NextRequest) {
    if (!(await getAdminSession())) return unauthorized();
    const productId = req.nextUrl.searchParams.get("productId") ?? "";
    const variant = req.nextUrl.searchParams.get("variant") === "daily_deal" ? "daily_deal" : "product";
    const format = req.nextUrl.searchParams.get("format") === "story" ? "story" : "post";
    try {
        const [[product], settings] = await Promise.all([loadPostProducts([productId]), getInstagramSettings()]);
        if (!product) return NextResponse.json({ error: "No se encontró el producto" }, { status: 404 });
        const png = await renderPostImage({
            name: product.name,
            brand: product.brand,
            price: product.price,
            regularPrice: product.regularPrice,
            imageUrl: product.imageUrl,
            variant,
            keyword: settings.keyword,
            format,
        });
        return new NextResponse(new Uint8Array(png), {
            headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
        });
    } catch (error) {
        return instagramErrorResponse(error, "Error generando la imagen");
    }
}
