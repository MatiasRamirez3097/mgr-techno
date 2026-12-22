import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidObjectId } from "mongoose";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { cardClass } from "@/components/admin/ui/styles";
import { SupplierEditor } from "@/components/admin/suppliers/SupplierEditor";
import { connectDB } from "@/lib/mongodb";
import { mapSupplierToDTO } from "@/lib/mappers/supplierMapper";
import { SupplierModel } from "@/models/Supplier";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Proveedor" };

export default async function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    if (!isValidObjectId(id)) notFound();
    await connectDB();
    const doc = await SupplierModel.findById(id).lean();
    if (!doc) notFound();
    const supplier = mapSupplierToDTO(doc as never);

    return (
        <div className="max-w-3xl">
            <AdminPageHeader title={supplier.name} back={{ href: "/admin/suppliers", label: "Proveedores" }} />
            <div className={`${cardClass} p-4 sm:p-6`}>
                <SupplierEditor supplier={JSON.parse(JSON.stringify(supplier))} />
            </div>
        </div>
    );
}
