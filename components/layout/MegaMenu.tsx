import type { CategoryDTO } from "@/types/shared/category";
import { CategoryGroups } from "./CategoryGroups";

interface Props {
    category: CategoryDTO;
    categories: CategoryDTO[];
}

export function MegaMenu({ category, categories }: Props) {
    return (
        <div className="absolute top-full left-4 right-4 bg-gray-900 border border-gray-700 rounded-2xl shadow-2xl z-50 p-6 max-h-[calc(100vh-8rem)] overflow-y-auto">
            <CategoryGroups
                category={category}
                categories={categories}
                className="grid grid-cols-4 gap-8"
            />
        </div>
    );
}
