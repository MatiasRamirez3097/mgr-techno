import { CategoryMenuManager } from "@/components/admin/categories/CategoryMenuManager";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { getCategoriesBase } from "@/services/categories/getCategoriesBase";

export const dynamic = "force-dynamic";

export default async function AdminCategoryMenuPage() {
    const categories = await getCategoriesBase({ limit: 0 });

    return (
        <div>
            <AdminPageHeader
                back={{ href: "/admin/categories", label: "Categorías" }}
                title="Menú de la tienda"
            />
            <CategoryMenuManager categories={categories} />
        </div>
    );
}
