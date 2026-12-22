"use client";

import { usePathname } from "next/navigation";
import { isOpenDuringMaintenance } from "@/lib/maintenance/maintenance";
import type { MaintenanceSettingsDTO } from "@/types/shared/settings";
import { MaintenanceCard } from "./MaintenanceCard";

/** En mantenimiento reemplaza la tienda por el aviso, salvo las páginas que siguen abiertas. */
export function MaintenanceGate({
    settings,
    children,
}: {
    // null = la tienda funciona normalmente
    settings: MaintenanceSettingsDTO | null;
    children: React.ReactNode;
}) {
    const pathname = usePathname();
    if (!settings || isOpenDuringMaintenance(pathname)) return children;

    return (
        <main className="min-h-screen bg-black flex items-center justify-center p-4">
            <MaintenanceCard settings={settings} />
        </main>
    );
}
