import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { DollarSettingsForm } from "@/components/admin/pricing/dollar/DollarSettingsForm";
import { getDollarSettings } from "@/services/pricing/dollar/dollarSettings";

export const dynamic = "force-dynamic";

export default async function DollarSettingsPage() {
    const settings = await getDollarSettings();
    return (
        <div className="max-w-4xl">
            <AdminPageHeader
                back={{ href: "/admin/comparator/dollar", label: "Ajuste por dólar" }}
                title="Configurar el ajuste por dólar"
            />
            <DollarSettingsForm settings={settings} />
        </div>
    );
}
