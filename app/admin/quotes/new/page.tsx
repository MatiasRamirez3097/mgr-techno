import { QuoteForm } from "@/components/admin/quotes/QuoteForm";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { getUsdExchangeRate } from "@/services/exchangeRates/getUsdExchangeRate";

// La cotización del dólar se consulta en cada visita
export const dynamic = "force-dynamic";

export default async function AdminNewQuotePage() {
    const usd = await getUsdExchangeRate();

    return (
        <div>
            <AdminPageHeader back={{ href: "/admin/quotes", label: "Presupuestos" }} title="Nuevo presupuesto" />
            <QuoteForm mode="create" bnaUsdRate={usd?.rate ?? null} />
        </div>
    );
}
