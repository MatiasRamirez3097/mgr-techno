import { revalidatePath } from "next/cache";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { categoryMenuSchema } from "@/lib/validators/categoryMenuSchema";
import { CategoryModel } from "@/models/Category";

/** Guarda el orden de las categorías y cuáles van como acceso directo en la barra. */
export async function updateCategoryMenu(data: unknown): Promise<void> {
    const { order, navIds } = categoryMenuSchema.parse(data);

    await connectDB();

    const nonRoot = await CategoryModel.exists({
        _id: { $in: navIds },
        parentId: { $ne: null },
    });
    if (nonRoot) {
        throw new BusinessError(
            "Sólo las categorías principales pueden ir en la barra",
            400,
        );
    }

    await CategoryModel.bulkWrite(
        order.map((id, i) => ({
            updateOne: {
                filter: { _id: new Types.ObjectId(id) },
                update: {
                    $set: { menuOrder: i + 1, showInNav: navIds.includes(id) },
                },
            },
        })),
    );

    try {
        // La barra está en el layout de la tienda: se regeneran todas sus páginas
        revalidatePath("/", "layout");
    } catch {
        // Ignorar si se ejecuta fuera del contexto de una petición Next.js
    }
}
