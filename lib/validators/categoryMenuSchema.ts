import { z } from "zod";
import { NAV_SHORTCUTS_LIMIT } from "@/constants/categories";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Categoría inválida");

export const categoryMenuSchema = z
    .object({
        // Todas las categorías en el orden en que se muestran (sólo importa entre hermanas)
        order: z.array(objectId).min(1, "No hay categorías para ordenar"),
        // Categorías raíz con acceso directo en la barra
        navIds: z
            .array(objectId)
            .max(
                NAV_SHORTCUTS_LIMIT,
                `Se pueden elegir hasta ${NAV_SHORTCUTS_LIMIT} accesos directos`,
            ),
    })
    .refine((d) => new Set(d.order).size === d.order.length, {
        message: "Hay categorías repetidas",
    })
    .refine((d) => d.navIds.every((id) => d.order.includes(id)), {
        message: "Los accesos directos tienen que estar en la lista",
    });
