import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { RmaCaseForm, type RmaCaseFormDefaults } from "@/components/admin/rma/RmaCaseForm";
import { connectDB } from "@/lib/mongodb";
import { isBusinessError } from "@/lib/errors/BusinessError";
import { resolveRmaLinks } from "@/services/rma/createRmaCase";
import { createRmaCaseSchema } from "@/lib/validators/rmaSchema";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nuevo caso de RMA" };

interface Props {
    searchParams: Promise<{ inventoryItemId?: string; orderId?: string }>;
}

const EMPTY: RmaCaseFormDefaults = {
    inventoryItemId: null,
    orderId: null,
    productId: null,
    productName: "",
    serialNumber: "",
    customer: { name: "", email: "", phone: "", document: "" },
    warning: null,
};

/** Precarga desde un serial (?inventoryItemId=) o un pedido (?orderId=). */
async function loadDefaults(inventoryItemId?: string, orderId?: string): Promise<RmaCaseFormDefaults> {
    if (!inventoryItemId && !orderId) return EMPTY;
    await connectDB();
    try {
        const input = createRmaCaseSchema.parse({ inventoryItemId, orderId, customer: {}, issue: "-----" });
        const links = await resolveRmaLinks(input);
        const expires = links.warrantyExpiresAt?.toLocaleDateString("es-AR");
        return {
            inventoryItemId: links.inventoryItemId,
            orderId: links.orderId ? String(links.orderId) : null,
            productId: links.productId,
            productName: links.productName,
            serialNumber: links.serialNumber,
            customer: links.customer,
            warning:
                links.inWarranty === false
                    ? `La garantía venció el ${expires}.`
                    : !links.orderId
                      ? "Este serial no tiene un pedido asociado: no se puede calcular la garantía."
                      : null,
        };
    } catch (error) {
        return { ...EMPTY, warning: isBusinessError(error) ? error.message : "No se pudieron precargar los datos." };
    }
}

export default async function NewRmaPage({ searchParams }: Props) {
    const { inventoryItemId, orderId } = await searchParams;
    const defaults = await loadDefaults(inventoryItemId, orderId);
    return (
        <div className="max-w-3xl">
            <AdminPageHeader title="Nuevo caso de RMA" back={{ href: "/admin/rma", label: "Garantías" }} />
            <RmaCaseForm defaults={defaults} />
        </div>
    );
}
