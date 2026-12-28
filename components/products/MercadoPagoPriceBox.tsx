"use client";

import { INSTALLMENT_PROMO_COUNT } from "@/lib/pricing";
import { InstallmentPromoBadge } from "@/components/products/InstallmentPromoBadge";
import { useInstallmentPromoActive } from "@/components/products/useInstallmentPromoActive";

interface Props {
    // Precio de contado (con la oferta aplicada) y precio de lista (con recargo de MP)
    cashPrice: number;
    listPrice: number;
    installmentPromo: boolean;
    installmentPromoEndsAt: string | null;
    // Vigencia al renderizar en el servidor (para hidratar igual)
    serverActive: boolean;
}

const ars = (n: number) =>
    n.toLocaleString("es-AR", { maximumFractionDigits: 0 });

const endsAtLabel = (iso: string) =>
    new Date(iso).toLocaleDateString("es-AR", {
        day: "numeric",
        month: "numeric",
        timeZone: "America/Argentina/Buenos_Aires",
    });

// Texto exigido al publicitar cuotas: precio contado, cantidad y monto, TEA y CFT
function LegalLine({ cashPrice }: { cashPrice: number }) {
    return (
        <p className="text-[11px] text-gray-500">
            Precio contado ${ars(cashPrice)} · TEA 0,00 % · CFT 0,00 %
        </p>
    );
}

/**
 * Caja de Mercado Pago de la ficha. La página se cachea una hora, así que la
 * vigencia de la promo se vuelve a evaluar en el navegador para que se apague
 * justo en su fecha de fin.
 */
export function MercadoPagoPriceBox({
    cashPrice,
    listPrice,
    installmentPromo,
    installmentPromoEndsAt,
    serverActive,
}: Props) {
    const active = useInstallmentPromoActive(
        { installmentPromo, installmentPromoEndsAt },
        serverActive,
    );

    const n = INSTALLMENT_PROMO_COUNT;

    if (active) {
        const savings = listPrice - cashPrice;
        return (
            <div className="relative overflow-hidden bg-sky-950/60 p-5 border-t border-sky-500/40">
                <div className="absolute -top-10 -right-10 w-40 h-40 bg-sky-500/10 blur-3xl rounded-full pointer-events-none" />
                <div className="relative z-10 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <InstallmentPromoBadge size="md" />
                        <span className="text-xs font-semibold text-sky-200">
                            Mismo precio que en efectivo
                        </span>
                        {installmentPromoEndsAt && (
                            <span className="text-xs text-sky-300/80">
                                · Hasta el {endsAtLabel(installmentPromoEndsAt)}
                            </span>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
                        <div>
                            <p className="text-3xl font-black text-white tracking-tight leading-none">
                                {n} x ${ars(cashPrice / n)}
                            </p>
                            <p className="mt-1.5 text-sm text-sky-100">
                                Total ${ars(cashPrice)} con Tarjeta de Crédito
                            </p>
                        </div>
                        {savings > 0 && (
                            <div className="flex flex-col sm:items-end">
                                <span className="text-sm text-gray-500 line-through">
                                    ${ars(listPrice)}
                                </span>
                                <span className="text-sm font-bold text-emerald-400">
                                    Ahorrás ${ars(savings)}
                                </span>
                            </div>
                        )}
                    </div>

                    <LegalLine cashPrice={cashPrice} />
                </div>
            </div>
        );
    }

    return (
        <div className="bg-black p-5 border-t border-gray-800 flex flex-col gap-2">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex flex-col gap-1.5">
                    <span className="text-sm text-gray-400 font-medium">
                        Precio de lista
                    </span>
                    <div className="flex items-center gap-2 text-white font-semibold text-sm">
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="w-5 h-5 text-brand"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z"
                            />
                        </svg>
                        {n} cuotas sin interés de ${ars(listPrice / n)}
                    </div>
                </div>

                <div className="text-2xl font-bold text-gray-300">
                    ${listPrice.toLocaleString("es-AR")}
                </div>
            </div>
            <LegalLine cashPrice={cashPrice} />
        </div>
    );
}
