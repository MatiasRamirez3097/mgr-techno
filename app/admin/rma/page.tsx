import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { buttonClass, inputClass } from "@/components/admin/ui/styles";
import { RmaCaseList } from "@/components/admin/rma/RmaCaseList";
import { RMA_TABS, listRmaCases, type RmaTab } from "@/services/rma/listRmaCases";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Garantías (RMA)" };

const EMPTY: Record<RmaTab, string> = {
    requested: "No hay solicitudes nuevas desde la tienda.",
    active: "No hay casos en curso.",
    supplier: "No hay equipos en ningún proveedor.",
    resolved: "No hay equipos resueltos esperando entrega.",
    done: "Todavía no hay casos terminados.",
};

interface Props {
    searchParams: Promise<{ tab?: string; page?: string; q?: string }>;
}

export default async function RmaPage({ searchParams }: Props) {
    const params = await searchParams;
    const tab: RmaTab = params.tab && Object.hasOwn(RMA_TABS, params.tab) ? (params.tab as RmaTab) : "active";
    const page = Math.max(Number(params.page) || 1, 1);
    const q = params.q?.trim() ?? "";

    const { cases, counts, pages } = await listRmaCases(tab, page, q);

    const chip = (active: boolean) =>
        `inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
            active
                ? "border-brand bg-brand/15 text-white"
                : "border-gray-700 bg-gray-900 text-gray-300 hover:border-gray-500 hover:text-white"
        }`;
    const href = (t: RmaTab, p = 1) => {
        const qs = new URLSearchParams({ tab: t });
        if (p > 1) qs.set("page", String(p));
        if (q) qs.set("q", q);
        return `/admin/rma?${qs}`;
    };

    return (
        <div className="max-w-5xl">
            <AdminPageHeader
                title="Garantías (RMA)"
                description="Equipos que los clientes traen por garantía: recepción, revisión, resolución y entrega."
                actions={
                    <>
                        <Link href="/admin/rma/stats" className={buttonClass.secondary}>
                            Estadísticas
                        </Link>
                        <Link href="/admin/rma/new" className={buttonClass.primary}>
                            Nuevo caso
                        </Link>
                    </>
                }
            />

            <nav className="mb-4 flex flex-wrap gap-2" aria-label="Estado">
                {(Object.keys(RMA_TABS) as RmaTab[]).map((t) => (
                    <Link key={t} href={href(t)} className={chip(t === tab)}>
                        {RMA_TABS[t].label}
                        <span className="text-xs text-gray-400">{counts[t].toLocaleString("es-AR")}</span>
                    </Link>
                ))}
            </nav>

            <form action="/admin/rma" className="mb-6 flex gap-2">
                <input type="hidden" name="tab" value={tab} />
                <input
                    name="q"
                    defaultValue={q}
                    placeholder="Buscar por número, cliente, documento, producto o serial"
                    className={inputClass}
                    aria-label="Buscar"
                />
                <button type="submit" className={buttonClass.secondary}>
                    Buscar
                </button>
            </form>

            <RmaCaseList cases={cases} empty={q ? `Nada coincide con "${q}".` : EMPTY[tab]} />

            {pages > 1 && (
                <div className="mt-6 flex items-center justify-between text-sm text-gray-400">
                    {page > 1 ? <Link href={href(tab, page - 1)} className="hover:text-white">← Anteriores</Link> : <span />}
                    <span>
                        Página {page} de {pages}
                    </span>
                    {page < pages ? <Link href={href(tab, page + 1)} className="hover:text-white">Siguientes →</Link> : <span />}
                </div>
            )}
        </div>
    );
}
