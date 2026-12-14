import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";
import { getSuppliers } from "@/services/suppliers/getSuppliers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Proveedores" };

export default async function SuppliersPage() {
    const suppliers = await getSuppliers();
    return (
        <div className="max-w-4xl">
            <AdminPageHeader
                title="Proveedores"
                description="Datos de contacto y garantía que da cada proveedor (se usa en los RMA)."
                actions={
                    <Link href="/admin/suppliers/new" className={buttonClass.primary}>
                        Nuevo proveedor
                    </Link>
                }
            />
            {suppliers.length === 0 ? (
                <p className={`${cardClass} p-6 text-sm text-gray-400`}>Todavía no hay proveedores.</p>
            ) : (
                <ul className={`${cardClass} divide-y divide-gray-800 overflow-hidden`}>
                    {suppliers.map((s) => (
                        <li key={s.id}>
                            <Link
                                href={`/admin/suppliers/${s.id}`}
                                className="flex flex-col gap-1 px-4 py-3 hover:bg-gray-800/60 sm:flex-row sm:items-center sm:justify-between"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm text-white">{s.name}</p>
                                    <p className="truncate text-xs text-gray-400">
                                        {[s.taxId, s.contactName, s.phone, s.email].filter(Boolean).join(" · ") || "Sin datos de contacto"}
                                    </p>
                                </div>
                                <span className={`text-xs ${s.warrantyMonths != null ? "text-gray-300" : "text-amber-300"}`}>
                                    {s.warrantyMonths != null ? `Garantía ${s.warrantyMonths} meses` : "Garantía sin cargar"}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
