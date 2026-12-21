import { cartRefreshSchema } from "@/lib/validators/cartRefreshSchema";
import { getCartProducts } from "@/services/products/getCartProducts";

// Precios vigentes de los productos del carrito (público, sólo publicados)
export async function POST(req: Request) {
    try {
        const body = await req.json().catch(() => null);
        const parsed = cartRefreshSchema.safeParse(body);

        if (!parsed.success) {
            return Response.json(
                { error: "Datos inválidos" },
                { status: 400 },
            );
        }

        const products = await getCartProducts(parsed.data.ids);
        return Response.json({ products });
    } catch (error) {
        console.error("Error in /api/cart/refresh:", error);
        return Response.json(
            { error: "Error actualizando el carrito" },
            { status: 500 },
        );
    }
}
