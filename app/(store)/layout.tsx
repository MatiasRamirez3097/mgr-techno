import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { MaintenanceGate } from "@/components/maintenance/MaintenanceGate";
import { getMaintenanceSettings } from "@/services/settings/getMaintenanceSettings";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Analytics } from "@vercel/analytics/next";
import MetaPixel from "@/components/MetaPixel";
import { PageViewTracker } from "@/components/analytics/PageViewTracker";
import { StoreSettingsProvider } from "@/components/providers/StoreSettingsProvider";
import { DailyDealProvider } from "@/components/providers/DailyDealProvider";
import { DailyDealModal } from "@/components/dailyDeals/DailyDealModal";
import { getStoreSettings } from "@/services/settings/getStoreSettings";
import { getActiveDailyDeal } from "@/services/dailyDeals/getActiveDailyDeal";

export default async function StoreLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const [settings, dailyDeal, maintenance, session] = await Promise.all([
        getStoreSettings(),
        // Si falla, la tienda sigue andando sin la oferta del día
        getActiveDailyDeal().catch((error) => {
            console.error("Error leyendo la oferta del día:", error);
            return null;
        }),
        getMaintenanceSettings(),
        getServerSession(authOptions),
    ]);

    // El admin sigue viendo la tienda, con un aviso arriba
    const isAdmin =
        (session as { role?: string } | null)?.role === "administrator";

    return (
        <StoreSettingsProvider settings={settings}>
            <MaintenanceGate
                settings={maintenance.enabled && !isAdmin ? maintenance : null}
            >
                <DailyDealProvider deal={dailyDeal}>
                    <div className="flex flex-col min-h-screen">
                        {maintenance.enabled && isAdmin && (
                            <p className="bg-amber-400 text-black text-sm font-medium text-center px-4 py-2">
                                La tienda está en mantenimiento: sólo los
                                administradores la ven.{" "}
                                <Link
                                    href="/admin/settings#mantenimiento"
                                    className="underline"
                                >
                                    Cambiar
                                </Link>
                            </p>
                        )}
                        <Navbar />
                        <main className="flex-1">{children}</main>
                        <Footer />
                    </div>
                    <DailyDealModal />
                </DailyDealProvider>
            </MaintenanceGate>
            <MetaPixel />
            <Analytics />
            <Suspense fallback={null}>
                <PageViewTracker />
            </Suspense>
        </StoreSettingsProvider>
    );
}

export const metadata: Metadata = {
    metadataBase: new URL("https://www.mgrtechno.com.ar"),
    title: {
        default: "MGR Techno — Tecnología en Rosario",
        template: "MGR Techno | %s",
    },
    description:
        "Componentes de PC, periféricos, refrigeración y más. Envíos a todo el país desde Rosario.",
    openGraph: {
        siteName: "MGR Techno",
        locale: "es_AR",
        type: "website",
    },
    verification: {
        google: process.env.GOOGLE_VERIFICATION,
    },
};

export const dynamic = "force-dynamic";
