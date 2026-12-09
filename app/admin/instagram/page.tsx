import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { FormSection } from "@/components/admin/ui/FormSection";
import { buttonClass } from "@/components/admin/ui/styles";
import { InstagramConnectionPanel } from "@/components/admin/instagram/InstagramConnectionPanel";
import { InstagramPublishButton } from "@/components/admin/instagram/InstagramPublishButton";
import { InstagramSettingsForm } from "@/components/admin/instagram/InstagramSettingsForm";
import { getInstagramSettings } from "@/services/instagram/getInstagramSettings";
import { getInstagramStatus } from "@/services/instagram/instagramAccess";
import { listInstagramPosts } from "@/services/instagram/listInstagramPosts";
import { listInstagramCommentReplies } from "@/services/instagram/listInstagramCommentReplies";
import type { InstagramCommentReplyDTO } from "@/types/shared/instagram";

const REPLY_STATUS: Record<InstagramCommentReplyDTO["status"], { label: string; className: string }> = {
    sent: { label: "Link enviado", className: "text-green-400" },
    skipped: { label: "Sin responder", className: "text-gray-400" },
    failed: { label: "Falló", className: "text-red-400" },
    processing: { label: "Procesando", className: "text-amber-300" },
};
import { getCategoryMargins } from "@/services/pricing/getCategoryMargins";

export const dynamic = "force-dynamic";

const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });

export default async function InstagramPage() {
    const [settings, status, posts, categories, replies] = await Promise.all([
        getInstagramSettings(),
        getInstagramStatus(),
        listInstagramPosts(),
        getCategoryMargins(),
        listInstagramCommentReplies(),
    ]);

    return (
        <div className="max-w-5xl">
            <AdminPageHeader
                title="Instagram"
                description="Posts con imagen y descripción armadas desde la tienda. Quien comente la palabra va a recibir el link por DM."
                actions={
                    status.configured && (
                        <InstagramPublishButton
                            kind="daily_deal"
                            label="Publicar las ofertas del día"
                            className={buttonClass.primary}
                        />
                    )
                }
            />
            <div className="flex flex-col gap-6">
                <InstagramConnectionPanel status={status} />

                <InstagramSettingsForm
                    initialSettings={settings}
                    categories={categories.map((c) => ({ id: c.id, name: c.name, depth: c.depth }))}
                />

                <FormSection
                    title="Publicaciones"
                    description="Para publicar un producto, usá el botón «Publicar en Instagram» en su ficha."
                >
                    {posts.length === 0 ? (
                        <p className="text-sm text-gray-400">Todavía no se publicó nada desde la tienda.</p>
                    ) : (
                        <ul className="flex flex-col gap-3 text-sm">
                            {posts.map((post) => (
                                <li key={post.id} className="border-b border-gray-800/60 pb-2">
                                    <span className="text-white font-medium">{formatDateTime(post.publishedAt)}</span>
                                    <span className="text-gray-500">
                                        {" "}
                                        · {post.kind === "daily_deal" ? "ofertas del día" : "producto"}
                                        {post.publishedBy === "auto" ? " · automática" : ""}
                                    </span>
                                    {post.permalink && (
                                        <a
                                            href={post.permalink}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="ml-2 text-brand hover:underline"
                                        >
                                            ver ↗
                                        </a>
                                    )}
                                    <span className="block text-gray-400">{post.productNames.join(" · ")}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </FormSection>

                <FormSection
                    title="Comentarios con la palabra"
                    description="Los últimos comentarios que pidieron el link y qué se hizo con cada uno."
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
                                        <span className="text-gray-500"> · @{reply.username || "?"}</span>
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
            </div>
        </div>
    );
}
