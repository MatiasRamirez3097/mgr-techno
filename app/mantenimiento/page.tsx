import { MaintenanceCard } from "@/components/maintenance/MaintenanceCard";
import { DEFAULT_MAINTENANCE_SETTINGS } from "@/lib/maintenance/maintenance";
import { getMaintenanceSettings } from "@/services/settings/getMaintenanceSettings";

export const metadata = {
    title: "Sitio en mantenimiento | MGR Techno",
    description: "La tienda está en pausa. Volvemos pronto.",
    robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

// Se muestra con MAINTENANCE_MODE=true (proxy.ts), aunque la base no responda
export default async function MaintenancePage() {
    const settings = await getMaintenanceSettings().catch((error) => {
        console.error("Error leyendo el modo mantenimiento:", error);
        return DEFAULT_MAINTENANCE_SETTINGS;
    });

    return (
        <main className="min-h-screen bg-black flex items-center justify-center p-4">
            <MaintenanceCard settings={settings} />
        </main>
    );
}
