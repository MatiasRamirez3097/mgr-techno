import Link from "next/link";
import { cardClass } from "@/components/admin/ui/styles";
import { RmaStatusBadge } from "./RmaStatusBadge";
import type { RmaCaseDTO } from "@/types/shared/rma";

// A partir de estos días abierto, el caso se marca como demorado
const STALE_DAYS = 15;

/** Lista de casos; cada fila abre el detalle. */
export function RmaCaseList({ cases, empty }: { cases: RmaCaseDTO[]; empty: string }) {
    if (cases.length === 0) {
        return <p className={`${cardClass} p-6 text-sm text-gray-400`}>{empty}</p>;
    }
    return (
        <ul className={`${cardClass} divide-y divide-gray-800 overflow-hidden`}>
            {cases.map((c) => {
                const active = c.status !== "closed" && c.status !== "cancelled";
                const stale = active && c.ageDays >= STALE_DAYS;
                return (
                    <li key={c.id}>
                        <Link
                            href={`/admin/rma/${c.id}`}
                            className="flex flex-col gap-2 px-4 py-3 hover:bg-gray-800/60 sm:flex-row sm:items-center sm:gap-4"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="text-sm text-white">
                                    <span className="font-mono font-semibold">{c.number}</span> · {c.productName}
                                </p>
                                <p className="truncate text-xs text-gray-400">
                                    {c.customer.name}
                                    {c.serialNumber && <span className="font-mono"> · S/N {c.serialNumber}</span>}
                                    {c.origin === "store" && " · desde la tienda"}
                                </p>
                                {c.status === "with_supplier" && c.supplierShipments.length > 0 && (
                                    <p className="text-xs text-fuchsia-300">
                                        En {c.supplierShipments[c.supplierShipments.length - 1].supplierName} desde el{" "}
                                        {new Date(c.supplierShipments[c.supplierShipments.length - 1].sentAt).toLocaleDateString("es-AR")}
                                    </p>
                                )}
                            </div>
                            <div className="flex items-center gap-3">
                                {c.inWarranty === false && (
                                    <span className="text-xs text-red-300">Fuera de garantía</span>
                                )}
                                <span className={`text-xs ${stale ? "font-semibold text-amber-300" : "text-gray-400"}`}>
                                    {c.ageDays} {c.ageDays === 1 ? "día" : "días"}
                                </span>
                                <RmaStatusBadge status={c.status} />
                            </div>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
