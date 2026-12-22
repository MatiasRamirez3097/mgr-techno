import { z } from "zod";

// Ids del carrito (persistido en el navegador) para traer sus precios vigentes
export const cartRefreshSchema = z.object({
    ids: z
        .array(z.string().regex(/^[a-f\d]{24}$/i, "Id de producto inválido"))
        .min(1)
        .max(100),
});

export type CartRefreshInput = z.infer<typeof cartRefreshSchema>;
