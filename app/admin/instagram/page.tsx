import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { FormSection } from "@/components/admin/ui/FormSection";
import { ResponsiveTable, type Column } from "@/components/admin/ui/ResponsiveTable";
import { Tabs } from "@/components/admin/ui/Tabs";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";
import { getOrderStatusMeta } from "@/components/admin/orders/orderStatusMeta";
import { InstagramConnectionPanel } from "@/components/admin/instagram/InstagramConnectionPanel";
import { InstagramInsightsButton } from "@/components/admin/instagram/InstagramInsightsButton";
import { InstagramPublishButton } from "@/components/admin/instagram/InstagramPublishButton";
import { InstagramSettingsForm } from "@/components/admin/instagram/InstagramSettingsForm";
import { InstagramStoryQueuePanel } from "@/components/admin/instagram/InstagramStoryQueuePanel";
import { listTodayStoryQueue } from "@/services/instagram/storyQueue";
import { getInstagramSettings } from "@/services/instagram/getInstagramSettings";
import { getInstagramStatus } from "@/services/instagram/instagramAccess";
import { getInstagramMetrics } from "@/services/instagram/getInstagramMetrics";
import { listInstagramCommentReplies } from "@/services/instagram/listInstagramCommentReplies";
import { getCategoryMargins } from "@/services/pricing/getCategoryMargins";
import { ANALYTICS_RANGES, parseAnalyticsRange, percentOf } from "@/lib/analytics/report";
import { PERMISSION_HELP } from "@/lib/instagram/insights";
import type {
    InstagramAttributedOrderDTO,
    InstagramCommentReplyDTO,
    InstagramPostMetricsDTO,
} from "@/types/shared/instagram";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Instagram" };

const REPLY_STATUS: Record<InstagramCommentReplyDTO["status"], { label: string; className: string }> = {
    sent: { label: "Link enviado", className: "text-green-400" },
    skipped: { label: "Sin responder", className: "text-gray-400" },
    failed: { label: "Falló", className: "text-red-400" },
    processing: { label: "Procesando", className: "text-amber-300" },
};

const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("es-AR"));
const money = (n: number) => `$${Math.round(n).toLocaleString("es-AR")}`;
const rate = (part: number, total: number) => {
    const p = percentOf(part, total);
    return p === null ? undefined : `${p}%`;
};

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
    return (
        <div className={`${cardClass} min-w-0 p-4`}>
            <p className="text-xs text-gray-400">{label}</p>
            <p className="mt-1 text-2xl font-bold text-white tabular-nums">{value}</p>
            {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
        </div>
    );
}

const postColumns: Column<InstagramPostMetricsDTO>[] = [
    {
        key: "post",
        header: "Post",
        mobile: "title",
        cell: ({ post }) => (
            <div className="min-w-0">
                <span className="text-white font-medium">{formatDateTime(post.publishedAt)}</span>
                <span className="text-gray-500">
                    {" "}
                    · {post.format === "story" ? "historia" : "post"}
                    {post.kind === "daily_deal" ? " · ofertas del día" : ""}
                    {post.publishedBy === "auto" ? " · automática" : ""}
                </span>
                {post.permalink && (
                    <a href={post.permalink} target="_blank" rel="noreferrer" className="ml-2 text-brand hover:underline">
                        ver ↗
                    </a>
                )}
                <span className="block max-w-md truncate text-xs text-gray-400" title={post.productNames.join(" · ")}>
                    {post.productNames.join(" · ")}
                </span>
            </div>
        ),
    },
    {
        key: "reach",
        header: "Alcance",
        align: "right",
        mobile: "field",
        cell: (r) => (r.insightsError && !r.insights ? <span className="text-amber-300" title={r.insightsError}>!</span> : num(r.insights?.reach)),
    },
    { key: "likes", header: "Me gusta", align: "right", mobile: "field", cell: (r) => num(r.insights?.likes) },
    { key: "saved", header: "Guardados", align: "right", mobile: "field", cell: (r) => num(r.insights?.saved) },
    { key: "requests", header: "Pidieron", mobileLabel: "Pidieron el link", align: "right", mobile: "field", cell: (r) => num(r.funnel.requests) },
    { key: "dms", header: "DMs", align: "right", mobile: "field", cell: (r) => num(r.funnel.dmsSent) },
    {
        key: "opened",
        header: "Abrieron",
        mobileLabel: "Abrieron el link",
        align: "right",
        mobile: "field",
        cell: (r) => (
            <span title={`${num(r.funnel.clicks)} clics en total`}>
                {num(r.funnel.openedBy)}
                {r.funnel.dmsSent > 0 && (
                    <span className="ml-1 text-xs text-gray-500">{rate(r.funnel.openedBy, r.funnel.dmsSent)}</span>
                )}
            </span>
        ),
    },
    { key: "orders", header: "Pedidos", align: "right", mobile: "field", cell: (r) => num(r.funnel.orders) },
    {
        key: "revenue",
        header: "Facturado",
        align: "right",
        mobile: "field",
        cell: (r) => (r.funnel.revenue > 0 ? money(r.funnel.revenue) : "—"),
    },
];

const orderColumns: Column<InstagramAttributedOrderDTO>[] = [
    {
        key: "order",
        header: "Pedido",
        mobile: "title",
        cell: (o) => (
            <Link href={`/admin/orders/${o.id}`} className="text-gray-100 hover:text-brand">
                #{o.id.slice(-6).toUpperCase()} · {o.customerName}
            </Link>
        ),
    },
    { key: "date", header: "Fecha", mobile: "subtitle", cell: (o) => formatDateTime(o.createdAt) },
    {
        key: "from",
        header: "Desde",
        mobile: "field",
        cell: (o) => (
            <span className="text-gray-300">
                {o.productName ?? (o.postKind === "daily_deal" ? "Ofertas del día" : "—")}
                {o.username && <span className="block text-xs text-gray-500">@{o.username}</span>}
            </span>
        ),
    },
    { key: "total", header: "Total", align: "right", mobile: "field", cell: (o) => money(o.total) },
    {
        key: "status",
        header: "Estado",
        mobile: "badge",
        cell: (o) => {
            const meta = getOrderStatusMeta(o.status);
            return <span className={`rounded-full border px-2 py-0.5 text-xs ${meta.color}`}>{meta.label}</span>;
        },
    },
];

interface Props {
    searchParams: Promise<{ days?: string }>;
}

export default async function InstagramPage({ searchParams }: Props) {
    const days = parseAnalyticsRange((await searchParams).days);
    const [settings, status, metrics, categories, replies, storyQueue] = await Promise.all([
        getInstagramSettings(),
        getInstagramStatus(),
        getInstagramMetrics(days),
        getCategoryMargins(),
        listInstagramCommentReplies(),
        listTodayStoryQueue(),
    ]);
    const { totals, totalInsights } = metrics;

    const chip = (active: boolean) =>
        `inline-flex items-center rounded-full border px-3 py-1.5 text-sm transition ${
            active
                ? "border-brand bg-brand/15 text-white"
                : "border-gray-700 bg-gray-900 text-gray-300 hover:border-gray-500 hover:text-white"
        }`;

    const metricsTab = (
        <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                    {ANALYTICS_RANGES.map((d) => (
                        <Link key={d} href={`/admin/instagram${d === 30 ? "" : `?days=${d}`}#metricas`} className={chip(d === days)}>
                            {d} días
                        </Link>
                    ))}
                </div>
                {status.configured && <InstagramInsightsButton />}
            </div>
            <p className="text-xs text-gray-500">
                Posts publicados desde la tienda en los últimos {days} días; lo de cada post es desde que se publicó
                hasta hoy. Alcance y me gusta los informa Instagram
                {metrics.lastInsightsUpdate ? ` (actualizado ${formatDateTime(metrics.lastInsightsUpdate)})` : ""}; el
                resto es medición propia. Un pedido cuenta si se hizo en el mismo navegador dentro de los 30 días de
                abrir el link.
            </p>

            {status.configured && (
                <InstagramStoryQueuePanel
                    items={storyQueue}
                    autoEnabled={settings.autoPublishDailyDealStories}
                    startTime={settings.storiesStartTime}
                    intervalMinutes={settings.storiesIntervalMinutes}
                />
            )}

            {metrics.missingInsightsPermission && (
                <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">
                    {PERMISSION_HELP}
                </p>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Alcance" value={num(totalInsights.reach)} hint={`${num(totalInsights.likes)} me gusta · ${num(totalInsights.saved)} guardados`} />
                <Stat label="Pidieron el link" value={num(totals.requests)} hint={`${num(totals.dmsSent)} DMs enviados`} />
                <Stat
                    label="Abrieron el link"
                    value={num(totals.openedBy)}
                    hint={rate(totals.openedBy, totals.dmsSent) && `${rate(totals.openedBy, totals.dmsSent)} de los DMs · ${num(totals.clicks)} clics`}
                />
                <Stat
                    label="Pedidos"
                    value={num(totals.orders)}
                    hint={totals.orders > 0 ? `${money(totals.revenue)} facturado` : undefined}
                />
            </div>

            <ResponsiveTable
                rows={metrics.posts}
                columns={postColumns}
                getRowKey={(r) => r.post.id}
                minWidth="900px"
                empty={`No se publicó nada desde la tienda en los últimos ${days} días. Para publicar un producto, usá el botón «Publicar en Instagram» en su ficha.`}
            />

            <section className="flex flex-col gap-3">
                <h2 className="text-base font-semibold text-white">Pedidos que vinieron de Instagram</h2>
                <ResponsiveTable
                    rows={metrics.orders}
                    columns={orderColumns}
                    getRowKey={(o) => o.id}
                    rowHref={(o) => `/admin/orders/${o.id}`}
                    empty="Todavía no hay pedidos hechos desde un link del DM en este período."
                />
            </section>
        </div>
    );

    const commentsTab = (
        <FormSection
            title="Pedidos de link"
            description="Los últimos comentarios y respuestas a historias con la palabra, y qué se hizo con cada uno."
        >
            {replies.length === 0 ? (
                <p className="text-sm text-gray-400">Todavía no llegó ninguno.</p>
            ) : (
                <ul className="flex flex-col gap-3 text-sm">
                    {replies.map((reply) => {
                        const meta = REPLY_STATUS[reply.status];
                        return (
                            <li key={reply.id} className="border-b border-gray-800/60 pb-2">
                                <span className="text-white font-medium">{formatDateTime(reply.createdAt)}</span>
                                <span className="text-gray-500">
                                    {" "}
                                    · @{reply.username || "?"}
                                    {reply.source === "story_reply" ? " · respuesta a historia" : ""}
                                </span>
                                <span className={`ml-2 ${meta.className}`}>{meta.label}</span>
                                <span className="block text-gray-400 break-words">«{reply.text}»</span>
                                {reply.reason && <span className="block text-gray-500">{reply.reason}</span>}
                                {reply.publicReplyError && (
                                    <span className="block text-amber-300">
                                        No se pudo responder en público: {reply.publicReplyError}
                                    </span>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </FormSection>
    );

    const settingsTab = (
        <div className="flex flex-col gap-6">
            <InstagramConnectionPanel status={status} />
            <InstagramSettingsForm
                initialSettings={settings}
                categories={categories.map((c) => ({ id: c.id, name: c.name, depth: c.depth }))}
            />
        </div>
    );

    const failedReplies = replies.filter((r) => r.status === "failed").length;
    const connectionProblem = !status.configured || Boolean(status.lastError);

    return (
        <div className="max-w-6xl">
            <AdminPageHeader
                title="Instagram"
                description="Posts e historias armados desde la tienda. Quien comente o responda la historia con la palabra recibe el link por DM."
                actions={
                    status.configured && (
                        <InstagramPublishButton kind="daily_deal" label="Publicar las ofertas del día…" className={buttonClass.primary} />
                    )
                }
            />
            <Tabs
                ariaLabel="Secciones de Instagram"
                tabs={[
                    { id: "metricas", label: "Métricas", content: metricsTab },
                    {
                        id: "comentarios",
                        label: "Comentarios",
                        badge: failedReplies > 0 ? `${failedReplies} con error` : replies.length || undefined,
                        attention: failedReplies > 0,
                        content: commentsTab,
                    },
                    {
                        id: "configuracion",
                        label: "Configuración",
                        badge: connectionProblem ? (status.configured ? "Error" : "Sin conectar") : undefined,
                        attention: connectionProblem,
                        content: settingsTab,
                    },
                ]}
            />
        </div>
    );
}
