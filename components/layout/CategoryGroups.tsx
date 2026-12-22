import Link from "next/link";
import type { CategoryDTO } from "@/types/shared/category";
import { getChildren } from "@/services/categories/helpers";

/** Subcategorías de una categoría, cada una con sus hijas debajo. */
export function CategoryGroups({
    category,
    categories,
    className,
}: {
    category: CategoryDTO;
    categories: CategoryDTO[];
    className: string;
}) {
    return (
        <div className={className}>
            {getChildren(categories, category.id).map((group) => {
                const children = getChildren(categories, group.id);
                return (
                    <div key={group.id}>
                        <Link
                            href={`/productos/categoria/${group.slug}`}
                            className="font-semibold text-white block hover:text-brand"
                        >
                            {group.name}
                        </Link>
                        {children.length > 0 && (
                            <div className="space-y-2 mt-3">
                                {children.map((child) => (
                                    <Link
                                        key={child.id}
                                        href={`/productos/categoria/${child.slug}`}
                                        className="block text-sm text-gray-400 hover:text-white"
                                    >
                                        {child.name}
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
