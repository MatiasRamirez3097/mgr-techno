import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { cardClass } from "@/components/admin/ui/styles";
import { SupplierEditor } from "@/components/admin/suppliers/SupplierEditor";

export const metadata: Metadata = { title: "Nuevo proveedor" };

export default function NewSupplierPage() {
    return (
        <div className="max-w-3xl">
            <AdminPageHeader title="Nuevo proveedor" back={{ href: "/admin/suppliers", label: "Proveedores" }} />
            <div className={`${cardClass} p-4 sm:p-6`}>
                <SupplierEditor />
            </div>
        </div>
    );
}
