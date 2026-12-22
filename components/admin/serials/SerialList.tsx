import Link from "next/link";
import { cardClass } from "@/components/admin/ui/styles";
import { SerialStatusBadge } from "./SerialStatusBadge";
import type { SerialSummaryDTO } from "@/types/shared/serial";

/** Lista de seriales; cada fila abre la ficha. */
export function SerialList({ serials, empty }: { serials: SerialSummaryDTO[]; empty: string }) {
    if (serials.length === 0) {
        return <div className={`${cardClass} px-6 py-10 text-center text-sm text-gray-400`}>{empty}</div>;
    }
    return (
        <ul className={`${cardClass} divide-y divide-gray-800 overflow-hidden`}>
            {serials.map((s) => (
                <li key={s.id}>
                    <Link
                        href={`/admin/inventory/serials?id=${s.id}`}
                        className="flex flex-col gap-1 px-4 py-3 hover:bg-gray-800/60 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                        <div className="min-w-0">
                            <p className="font-mono text-sm text-white">{s.serialNumber}</p>
                            <p className="truncate text-xs text-gray-400">{s.productName}</p>
                        </div>
                        <SerialStatusBadge status={s.status} />
                    </Link>
                </li>
            ))}
        </ul>
    );
}
