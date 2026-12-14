import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { buttonClass, inputClass } from "@/components/admin/ui/styles";
import { SerialList } from "@/components/admin/serials/SerialList";
import { SerialMigrationBanner } from "@/components/admin/serials/SerialMigrationBanner";
import { SerialTrace } from "@/components/admin/serials/SerialTrace";
import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models/Product";
import { getSerialTrace } from "@/services/serials/getSerialTrace";
import { getSerialMigrationStatus } from "@/services/serials/migrateSerialHistory";
import { getProductSerials, searchSerials } from "@/services/serials/searchSerials";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Seriales" };

interface Props {
    searchParams: Promise<{ q?: string; id?: string; productId?: string }>;
}

async function productName(productId: string) {
    await connectDB();
    const product = await ProductModel.findById(productId).select("name").lean<{ name?: string } | null>().catch(() => null);
    return product?.name ?? "Producto";
}

export default async function SerialsPage({ searchParams }: Props) {
    const { q = "", id, productId } = await searchParams;
    const query = q.trim();

    const migration = await getSerialMigrationStatus();

    let content: React.ReactNode = (
        <p className="text-sm text-gray-400">
            Escaneá o escribí un número de serie para ver cuándo se compró, en qué compra, a quién se vendió y todo su
            historial.
        </p>
    );

    if (id) {
        const trace = await getSerialTrace(id);
        content = trace ? <SerialTrace trace={trace} /> : <p className="text-sm text-gray-400">Serial no encontrado.</p>;
    } else if (query) {
        const results = await searchSerials(query);
        const trace = results.length === 1 ? await getSerialTrace(results[0].id) : null;
        content = trace ? (
            <SerialTrace trace={trace} />
        ) : (
            <SerialList serials={results} empty={`No hay seriales que coincidan con "${query}".`} />
        );
    } else if (productId) {
        const [name, serials] = await Promise.all([productName(productId), getProductSerials(productId)]);
        content = (
            <div className="space-y-3">
                <h2 className="text-base font-bold text-white">Seriales de {name}</h2>
                <SerialList serials={serials} empty="Este producto no tiene seriales cargados." />
            </div>
        );
    }

    return (
        <div className="max-w-4xl">
            <AdminPageHeader title="Seriales" description="Seguimiento de productos con número de serie" />

            {!migration.done && <SerialMigrationBanner pending={migration.withoutNormalized} />}

            <form action="/admin/inventory/serials" className="mb-6 flex gap-2">
                <input
                    name="q"
                    defaultValue={query}
                    // Con lector de códigos: escanear y listo (el lector manda Enter)
                    autoFocus
                    autoComplete="off"
                    inputMode="text"
                    placeholder="Número de serie"
                    className={`${inputClass} font-mono`}
                    aria-label="Número de serie"
                />
                <button type="submit" className={buttonClass.primary}>
                    Buscar
                </button>
            </form>

            {content}
        </div>
    );
}
