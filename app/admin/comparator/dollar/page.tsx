import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";
import { DollarAdjustmentTable } from "@/components/admin/pricing/dollar/DollarAdjustmentTable";
import { PriceAdjustmentHistory } from "@/components/admin/pricing/dollar/PriceAdjustmentHistory";
import { getDollarAdjustmentPreview } from "@/services/pricing/dollar/getDollarAdjustmentPreview";
import { getDollarAutomation } from "@/services/pricing/dollar/dollarSettings";
import { getPriceAdjustments } from "@/services/pricing/dollar/getPriceAdjustments";

export const dynamic = "force-dynamic";
// Aplicar o deshacer una tanda refresca esta página
export const maxDuration = 60;

export default async function DollarAdjustmentPage() {
    const [preview, adjustments, automation] = await Promise.all([
        getDollarAdjustmentPreview(),
        getPriceAdjustments(),
        getDollarAutomation(),
    ]);
    const { rate, rateDate, participants, rows, skipped } = preview;

    return (
        <div className="max-w-6xl">
            <AdminPageHeader
                title="Ajuste por dólar"
                description="Precios que proponemos cambiar por la variación del dólar oficial (BNA venta) de las 17 hs. Las bajas nunca se aplican solas."
                actions={
                    <Link href="/admin/comparator/dollar/settings" className={buttonClass.secondary}>
                        Configurar
                    </Link>
                }
            />

            <div className="mb-6 grid gap-3 sm:grid-cols-3">
                <div className={`${cardClass} p-4`}>
                    <p className="text-xs text-gray-400">
                        Dólar de las 17 hs{rateDate && ` del ${rateDate.split("-").reverse().join("/")}`}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-white">
                        {rate ? `$${rate.toLocaleString("es-AR")}` : "No disponible"}
                    </p>
                </div>
                <div className={`${cardClass} p-4`}>
                    <p className="text-xs text-gray-400">Productos que siguen al dólar</p>
                    <p className="mt-1 text-2xl font-bold text-white">{participants}</p>
                </div>
                <div className={`${cardClass} p-4`}>
                    <p className="text-xs text-gray-400">Ajuste automático</p>
                    <p className="mt-1 text-2xl font-bold text-white">
                        {{ off: "Apagado", notify: "Sólo avisa", apply: "Aplica solo" }[automation.mode]}
                    </p>
                    {automation.mode !== "off" && (
                        <p className="mt-1 text-xs text-gray-400">
                            Desde {automation.minPercent}% y hasta {automation.maxPercent}% de variación
                        </p>
                    )}
                </div>
            </div>

            {participants === 0 ? (
                <div className={`${cardClass} p-6 text-sm text-gray-300`}>
                    Todavía ningún producto sigue al dólar.{" "}
                    <Link href="/admin/comparator/dollar/settings" className="text-brand hover:underline">
                        Elegí cuáles
                    </Link>{" "}
                    para empezar: desde ese momento se registra su precio y el dólar del día.
                </div>
            ) : !rate ? (
                <div className={`${cardClass} p-6 text-sm text-amber-300`}>
                    No se pudo obtener la cotización de las 17 hs. Probá de nuevo en unos minutos.
                </div>
            ) : rows.length === 0 ? (
                <div className={`${cardClass} p-6 text-sm text-gray-300`}>
                    No hay precios para ajustar con el dólar de hoy.
                </div>
            ) : (
                <DollarAdjustmentTable rows={rows} rate={rate} />
            )}

            {skipped.length > 0 && (
                <details className={`${cardClass} mt-6 p-4 text-sm`}>
                    <summary className="cursor-pointer text-gray-300">{skipped.length} producto(s) sin propuesta</summary>
                    <ul className="mt-3 space-y-1 text-gray-400">
                        {skipped.map((s) => (
                            <li key={s.productId}>
                                <Link href={`/admin/products/${s.productId}`} className="text-white hover:text-brand">
                                    {s.name}
                                </Link>
                                : {s.reason}
                            </li>
                        ))}
                    </ul>
                </details>
            )}

            <PriceAdjustmentHistory adjustments={adjustments} />
        </div>
    );
}
