import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { cardClass } from "@/components/admin/ui/styles";
import { RMA_RESOLUTION_LABELS } from "@/lib/rma/rma";
import { RMA_STATS_PERIODS, parseStatsMonths, type RateRow } from "@/lib/rma/rmaStats";
import { getRmaStats } from "@/services/rma/getRmaStats";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Estadísticas de garantías" };

const money = (n: number) => `$${n.toLocaleString("es-AR")}`;
const days = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("es-AR")} días`);
const pct = (r: number | null) =>
    r === null ? "—" : `${(r * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
    return (
        <div className={`${cardClass} p-4`}>
            <p className="text-xs text-gray-400">{label}</p>
            <p className="mt-1 text-2xl font-bold text-white">{value}</p>
            {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
        </div>
    );
}

function RateTable({
    title,
    rows,
    baseLabel,
    empty,
}: {
    title: string;
    rows: RateRow[];
    baseLabel: string;
    empty: string;
}) {
    return (
        <section className={`${cardClass} overflow-hidden`}>
            <h2 className="border-b border-gray-800 px-4 py-3 text-base font-bold text-white">{title}</h2>
            {rows.length === 0 ? (
                <p className="px-4 py-3 text-sm text-gray-400">{empty}</p>
            ) : (
                <table className="w-full text-sm">
                    <thead className="text-xs text-gray-400">
                        <tr>
                            <th className="px-4 py-2 text-left font-medium"></th>
                            <th className="px-2 py-2 text-right font-medium">Fallas</th>
                            <th className="px-2 py-2 text-right font-medium">{baseLabel}</th>
                            <th className="px-4 py-2 text-right font-medium">Tasa</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                        {rows.map((row) => (
                            <tr key={row.key}>
                                <td className="px-4 py-2 text-gray-200">{row.name}</td>
                                <td className="px-2 py-2 text-right text-white">{row.cases}</td>
                                <td className="px-2 py-2 text-right text-gray-400">{row.base || "—"}</td>
                                <td
                                    className={`px-4 py-2 text-right ${
                                        row.rate !== null && row.rate >= 0.05 ? "text-red-300" : "text-gray-200"
                                    }`}
                                >
                                    {pct(row.rate)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </section>
    );
}

export default async function RmaStatsPage({ searchParams }: { searchParams: Promise<{ months?: string }> }) {
    const months = parseStatsMonths((await searchParams).months);
    const stats = await getRmaStats(months);
    const { totals, time, cost } = stats;

    const chip = (active: boolean) =>
        `inline-flex items-center rounded-full border px-3 py-1.5 text-sm transition ${
            active
                ? "border-brand bg-brand/15 text-white"
                : "border-gray-700 bg-gray-900 text-gray-300 hover:border-gray-500 hover:text-white"
        }`;

    return (
        <div className="max-w-5xl">
            <AdminPageHeader
                title="Estadísticas de garantías"
                description="Casos abiertos en el período. La tasa de falla compara las fallas con las unidades vendidas (o compradas, por proveedor) en el mismo período: es una aproximación."
                back={{ href: "/admin/rma", label: "Garantías (RMA)" }}
            />

            <nav className="mb-6 flex flex-wrap gap-2" aria-label="Período">
                {RMA_STATS_PERIODS.map((m) => (
                    <Link key={m} href={`/admin/rma/stats?months=${m}`} className={chip(m === months)}>
                        Últimos {m} meses
                    </Link>
                ))}
            </nav>

            <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat
                    label="Casos"
                    value={totals.cases.toLocaleString("es-AR")}
                    hint={`${totals.fromStore} desde la tienda`}
                />
                <Stat
                    label="Fallas"
                    value={totals.failures.toLocaleString("es-AR")}
                    hint="Sin cancelados, sin falla ni rechazados"
                />
                <Stat label="En curso" value={totals.open.toLocaleString("es-AR")} />
                <Stat
                    label="Resolución (mediana)"
                    value={days(time.medianDaysToResolve)}
                    hint={`Promedio: ${days(time.avgDaysToResolve)}`}
                />
            </div>

            <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section className={`${cardClass} p-4`}>
                    <h2 className="mb-3 text-base font-bold text-white">Tiempos</h2>
                    <dl className="grid grid-cols-2 gap-y-2 text-sm">
                        <dt className="text-gray-400">Desde que se abre hasta la resolución</dt>
                        <dd className="text-right text-white">{days(time.medianDaysToResolve)}</dd>
                        <dt className="text-gray-400">Con el equipo en el local</dt>
                        <dd className="text-right text-white">{days(time.medianDaysInShop)}</dd>
                        <dt className="text-gray-400">En el proveedor</dt>
                        <dd className="text-right text-white">{days(time.medianDaysAtSupplier)}</dd>
                    </dl>
                    <p className="mt-2 text-xs text-gray-500">Medianas de los casos ya resueltos.</p>
                </section>

                <section className={`${cardClass} p-4`}>
                    <h2 className="mb-3 text-base font-bold text-white">Costo</h2>
                    <dl className="grid grid-cols-2 gap-y-2 text-sm">
                        <dt className="text-gray-400">Reemplazos entregados ({cost.replacements})</dt>
                        <dd className="text-right text-red-300">{money(cost.replacementsCost)}</dd>
                        <dt className="text-gray-400">Unidades defectuosas ({cost.defective})</dt>
                        <dd className="text-right text-red-300">{money(cost.defectiveCost)}</dd>
                        <dt className="text-gray-400">Notas de crédito del proveedor</dt>
                        <dd className="text-right text-emerald-300">{money(cost.supplierCredits)}</dd>
                        <dt className="text-gray-400">Unidades cambiadas por el proveedor</dt>
                        <dd className="text-right text-emerald-300">{cost.supplierReplacements}</dd>
                        <dt className="text-gray-400">Devoluciones / NC al cliente</dt>
                        <dd className="text-right text-white">{cost.refundsToCustomers}</dd>
                    </dl>
                    <p className="mt-2 text-xs text-gray-500">
                        Costos de compra sin IVA. El monto devuelto al cliente no se registra en el caso.
                    </p>
                </section>
            </div>

            {stats.resolutions.length > 0 && (
                <section className={`${cardClass} mb-6 p-4`}>
                    <h2 className="mb-3 text-base font-bold text-white">Resoluciones</h2>
                    <div className="flex flex-wrap gap-2">
                        {stats.resolutions.map((r) => (
                            <span
                                key={r.resolution}
                                className="rounded-full border border-gray-700 bg-gray-900 px-3 py-1 text-sm text-gray-200"
                            >
                                {RMA_RESOLUTION_LABELS[r.resolution]}: <strong className="text-white">{r.count}</strong>
                            </span>
                        ))}
                    </div>
                </section>
            )}

            <div className="grid grid-cols-1 gap-4">
                <RateTable title="Por producto" rows={stats.byProduct} baseLabel="Vendidas" empty="Sin fallas en el período." />
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <RateTable
                        title="Por marca"
                        rows={stats.byBrand}
                        baseLabel="Vendidas"
                        empty="Sin fallas con marca cargada."
                    />
                    <RateTable
                        title="Por proveedor"
                        rows={stats.bySupplier}
                        baseLabel="Compradas"
                        empty="Sin fallas con la compra identificada (hace falta el serial de la unidad)."
                    />
                </div>
            </div>
        </div>
    );
}
