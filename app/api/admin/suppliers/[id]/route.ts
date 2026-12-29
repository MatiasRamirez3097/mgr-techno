import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getAdminActor, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { mapSupplierToDTO } from "@/lib/mappers/supplierMapper";
import { parseWarrantyMonths } from "@/lib/suppliers/supplierWarranty";
import { SupplierModel } from "@/models/Supplier";

const clean = (v: unknown) => (typeof v === "string" ? v.trim() || null : null);

/** Edita un proveedor (SupplierForm en modo edición). */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
    if (!(await getAdminActor())) return unauthorized();
    try {
        await connectDB();
        const { id } = await params;
        const body = await req.json();

        const name = clean(body.name);
        if (!name) return NextResponse.json({ error: "Nombre requerido" }, { status: 400 });
        const taxId = typeof body.taxId === "string" ? body.taxId.replace(/[^0-9]/g, "") || null : null;

        if (taxId && (await SupplierModel.exists({ taxId, _id: { $ne: id } }))) {
            return NextResponse.json({ error: "Ya existe un proveedor con ese CUIT" }, { status: 409 });
        }

        const supplier = await SupplierModel.findByIdAndUpdate(
            id,
            {
                $set: {
                    name,
                    taxId,
                    email: clean(body.email),
                    phone: clean(body.phone),
                    website: clean(body.website),
                    contactName: clean(body.contactName),
                    notes: clean(body.notes),
                    warrantyMonths: parseWarrantyMonths(body.warrantyMonths),
                    defaultCurrency: body.defaultCurrency === "USD" ? "USD" : "ARS",
                    address: {
                        street: clean(body.address?.street),
                        city: clean(body.address?.city),
                        state: clean(body.address?.state),
                        zip: clean(body.address?.zip),
                        country: body.address?.country || "AR",
                    },
                    ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
                },
            },
            { returnDocument: "after", runValidators: true },
        ).lean();
        if (!supplier) return NextResponse.json({ error: "Proveedor no encontrado" }, { status: 404 });

        return NextResponse.json({ success: true, data: mapSupplierToDTO(supplier as never) });
    } catch (error) {
        console.error("Error actualizando proveedor:", error);
        return NextResponse.json({ error: "Error actualizando el proveedor" }, { status: 500 });
    }
}
