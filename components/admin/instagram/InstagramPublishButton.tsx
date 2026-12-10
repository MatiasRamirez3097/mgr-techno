"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormModal } from "@/components/admin/FormModal";
import { buttonClass, hintClass, labelClass, textareaClass } from "@/components/admin/ui/styles";
import { MAX_CAPTION_LENGTH, MAX_HASHTAGS, countHashtags, validateCaption } from "@/lib/instagram/caption";
import type { InstagramDraft, InstagramPostDTO, InstagramPostKind } from "@/types/shared/instagram";

type Draft = InstagramDraft & { warning: string | null };

/**
 * Botón "Publicar en Instagram": abre la vista previa (imágenes y descripción editable) y publica.
 * Para un producto o para el carrusel de las ofertas del día.
 */
export function InstagramPublishButton({
    kind,
    productId,
    label = "Publicar en Instagram",
    className = buttonClass.secondary,
}: {
    kind: InstagramPostKind;
    productId?: string;
    label?: string;
    className?: string;
}) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [publishing, setPublishing] = useState(false);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [caption, setCaption] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [published, setPublished] = useState<InstagramPostDTO | null>(null);
    // Ofertas del día: qué publicar (carrusel, historias o ambos)
    const [withPost, setWithPost] = useState(true);
    const [withStories, setWithStories] = useState(false);
    const [storiesScheduled, setStoriesScheduled] = useState<number | null>(null);

    async function openModal() {
        setOpen(true);
        setLoading(true);
        setError(null);
        setPublished(null);
        setStoriesScheduled(null);
        setDraft(null);
        try {
            const params = new URLSearchParams({ kind, ...(productId ? { productId } : {}) });
            const res = await fetch(`/api/admin/instagram/draft?${params}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error");
            setDraft(data);
            setCaption(data.caption);
            setWithPost(!data.alreadyPublished);
            setWithStories(kind === "daily_deal" && !data.storiesScheduled);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Error armando la publicación");
        } finally {
            setLoading(false);
        }
    }

    const isDeal = kind === "daily_deal";
    const doPost = !isDeal || withPost;
    const doStories = isDeal && withStories && !draft?.storiesScheduled;

    async function publish() {
        const parts = [
            doPost && (isDeal ? "el carrusel de las ofertas del día" : "este producto"),
            doStories && `las historias (una por producto, cada ${draft?.storiesIntervalMinutes ?? 60} minutos, la primera ahora)`,
        ].filter(Boolean);
        if (!confirm(`¿Publicar ${parts.join(" y ")} en Instagram? Queda visible para todos tus seguidores.`)) return;
        setPublishing(true);
        setError(null);
        try {
            if (doStories) {
                const res = await fetch("/api/admin/instagram/story-queue", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "schedule" }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Error programando las historias");
                setStoriesScheduled(data.scheduled);
            }
            if (doPost) {
                const res = await fetch("/api/admin/instagram/publish", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(kind === "product" ? { kind, productId, caption } : { kind, caption }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Error");
                setPublished(data.post);
            }
            router.refresh();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Error publicando");
        } finally {
            setPublishing(false);
        }
    }

    const captionError = draft && doPost ? validateCaption(caption) : null;
    const done = published !== null || storiesScheduled !== null;
    const hashtags = countHashtags(caption);

    return (
        <>
            <button type="button" onClick={openModal} className={className}>
                {label}
            </button>
            {open && (
                <FormModal title={kind === "daily_deal" ? "Publicar las ofertas del día" : "Publicar en Instagram"}>
                    {loading && <p className="text-sm text-gray-400">Armando la publicación…</p>}

                    {done ? (
                        <div className="flex flex-col gap-3">
                            {published && <p className="text-sm text-green-400">¡Publicado!</p>}
                            {storiesScheduled !== null && (
                                <p className="text-sm text-green-400">
                                    {storiesScheduled} historias programadas. La primera sale en los próximos 5 minutos.
                                </p>
                            )}
                            {published?.permalink && (
                                <a
                                    href={published.permalink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-sm text-brand hover:underline"
                                >
                                    Ver la publicación en Instagram ↗
                                </a>
                            )}
                            <div className="flex justify-end">
                                <button type="button" onClick={() => setOpen(false)} className={buttonClass.primary}>
                                    Cerrar
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {draft && (
                                <div className="flex flex-col gap-4">
                                    {draft.warning && (
                                        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                                            {draft.warning}
                                        </p>
                                    )}
                                    {isDeal && (
                                        <fieldset className="flex flex-col gap-2 rounded-lg border border-gray-700 px-3 py-2">
                                            <legend className={labelClass}>Qué publicar</legend>
                                            <label className="flex items-center gap-2 text-sm text-gray-200">
                                                <input
                                                    type="checkbox"
                                                    checked={withPost}
                                                    onChange={(e) => setWithPost(e.target.checked)}
                                                />
                                                Post (carrusel)
                                                {draft.alreadyPublished && (
                                                    <span className="text-amber-300">· ya se publicó hoy, quedaría repetido</span>
                                                )}
                                            </label>
                                            <label className="flex items-center gap-2 text-sm text-gray-200">
                                                <input
                                                    type="checkbox"
                                                    checked={doStories}
                                                    disabled={draft.storiesScheduled}
                                                    onChange={(e) => setWithStories(e.target.checked)}
                                                />
                                                Historias (una por producto, cada {draft.storiesIntervalMinutes ?? 60} min)
                                                {draft.storiesScheduled && (
                                                    <span className="text-gray-400">· ya están programadas hoy</span>
                                                )}
                                            </label>
                                        </fieldset>
                                    )}
                                    {!isDeal && draft.alreadyPublished && (
                                        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-300">
                                            Este producto ya se publicó. Si publicás de nuevo, va a quedar repetido.
                                        </p>
                                    )}
                                    <div className="flex gap-3 overflow-x-auto pb-2">
                                        {draft.previewImageUrls.map((url, i) => (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                key={url}
                                                src={url}
                                                alt={draft.productNames[i] ?? ""}
                                                className="h-72 w-auto shrink-0 rounded-lg border border-gray-700 bg-gray-800"
                                            />
                                        ))}
                                    </div>
                                    {draft.previewImageUrls.length > 1 && (
                                        <p className={hintClass}>Carrusel de {draft.previewImageUrls.length} imágenes.</p>
                                    )}
                                    <div>
                                        <label className={labelClass} htmlFor="ig-caption">
                                            Descripción
                                        </label>
                                        <textarea
                                            id="ig-caption"
                                            value={caption}
                                            onChange={(e) => setCaption(e.target.value)}
                                            rows={12}
                                            className={textareaClass}
                                        />
                                        <p className={`${hintClass} ${captionError ? "text-red-400" : ""}`}>
                                            {captionError ??
                                                `${caption.length}/${MAX_CAPTION_LENGTH} caracteres · ${hashtags}/${MAX_HASHTAGS} hashtags`}
                                        </p>
                                    </div>
                                </div>
                            )}
                            {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
                            <div className="mt-5 flex flex-wrap justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    disabled={publishing}
                                    className={buttonClass.secondary}
                                >
                                    Cancelar
                                </button>
                                {draft && (
                                    <button
                                        type="button"
                                        onClick={publish}
                                        disabled={
                                            publishing ||
                                            Boolean(captionError) ||
                                            Boolean(draft.warning) ||
                                            (!doPost && !doStories)
                                        }
                                        className={buttonClass.primary}
                                    >
                                        {publishing ? "Publicando… (puede tardar unos segundos)" : "Publicar"}
                                    </button>
                                )}
                            </div>
                        </>
                    )}
                </FormModal>
            )}
        </>
    );
}
