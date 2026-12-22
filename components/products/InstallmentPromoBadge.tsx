import { INSTALLMENT_PROMO_COUNT } from "@/lib/pricing";

// Etiqueta de la promo "3 cuotas sin interés al precio de contado".
// Celeste, para no confundirse con la de oferta (brand) ni la de envío gratis (verde).
export function InstallmentPromoBadge({
    size = "sm",
}: {
    size?: "sm" | "md";
}) {
    const sizeClass =
        size === "md" ? "text-xs px-3 py-1.5" : "text-[10px] px-2 py-1";
    return (
        <span
            className={`${sizeClass} inline-flex items-center gap-1 bg-sky-500 text-white font-bold rounded-full uppercase tracking-wider shadow-lg shadow-sky-500/20`}
        >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                className={size === "md" ? "w-4 h-4" : "w-3 h-3"}
                aria-hidden="true"
            >
                <path d="M2.5 4A1.5 1.5 0 001 5.5V6h18v-.5A1.5 1.5 0 0017.5 4h-15zM19 8.5H1v6A1.5 1.5 0 002.5 16h15a1.5 1.5 0 001.5-1.5v-6zM3 13.25a.75.75 0 01.75-.75h1.5a.75.75 0 010 1.5h-1.5a.75.75 0 01-.75-.75zm4.75-.75a.75.75 0 000 1.5h3.5a.75.75 0 000-1.5h-3.5z" />
            </svg>
            {INSTALLMENT_PROMO_COUNT} cuotas sin interés
        </span>
    );
}
