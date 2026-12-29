import { connectDB } from "@/lib/mongodb";
import { PurchaseForm } from "@/components/admin/PurchaseForm";
import { getUsdExchangeRate } from "@/services/exchangeRates/getUsdExchangeRate";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";

// La cotización del dólar se consulta en cada visita
export const dynamic = "force-dynamic";

export default async function AdminNewPurchasePage() {
    await connectDB();
    const usd = await getUsdExchangeRate();

    return (
        <div>
            <AdminPageHeader
                back={{ href: "/admin/purchases", label: "Compras" }}
                title="Nueva compra"
            />
            <PurchaseForm mode="create" initialUsdRate={usd?.rate ?? null} />
        </div>
    );
}
