import { Clock3, Wrench } from "lucide-react";
import { getReturnLabel } from "@/lib/maintenance/maintenance";
import type { MaintenanceSettingsDTO } from "@/types/shared/settings";

/** Aviso de mantenimiento. Lo usan la tienda, /mantenimiento y la vista previa del admin. */
export function MaintenanceCard({ settings }: { settings: MaintenanceSettingsDTO }) {
    return (
        <div className="bg-gray-900 border border-gray-800 rounded-3xl p-8 max-w-lg w-full text-center shadow-2xl relative overflow-hidden">
            {/* Brillo de fondo */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-brand/10 blur-3xl rounded-full pointer-events-none" />

            <div className="w-20 h-20 bg-brand/10 border border-brand/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Wrench className="w-10 h-10 text-brand" />
            </div>

            <h1 className="text-3xl font-black text-white tracking-tight mb-3 break-words">
                {settings.title}
            </h1>

            <p className="text-gray-400 leading-relaxed mb-6 whitespace-pre-line break-words">
                {settings.message}
            </p>

            <div className="flex items-center justify-center gap-2 text-brand font-medium bg-brand/10 py-3 px-4 rounded-xl w-fit mx-auto">
                <Clock3 className="w-5 h-5 shrink-0" />
                <span>{getReturnLabel(settings.returnDate)}</span>
            </div>

            {settings.contactText && (
                <p className="text-sm text-gray-500 mt-6 whitespace-pre-line break-words">
                    {settings.contactText}
                </p>
            )}

            {settings.showWhatsapp && (
                <a
                    href="https://wa.me/5493417223739"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-6 inline-flex w-full items-center justify-center px-6 py-3 rounded-xl bg-brand text-white font-medium hover:brightness-110 transition-all"
                >
                    Contactar por WhatsApp
                </a>
            )}
        </div>
    );
}
