"use client";

import { useRouter } from "next/navigation";
import { SupplierForm } from "@/components/admin/SupplierForm";
import type { SupplierDTO } from "@/types/shared/supplier";

/** SupplierForm en una página propia (alta o edición). */
export function SupplierEditor({ supplier }: { supplier?: SupplierDTO }) {
    const router = useRouter();
    return (
        <SupplierForm
            mode={supplier ? "edit" : "create"}
            supplier={supplier}
            onCancel={() => router.push("/admin/suppliers")}
        />
    );
}
