"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormModal } from "@/components/admin/FormModal";
import { buttonClass, hintClass } from "@/components/admin/ui/styles";

/**
 * Botón "Publicar historia": muestra la imagen 9:16 y la publica. Quien responda la historia con
 * la palabra recibe el link del producto por DM.
 */
export function InstagramStoryButton({ productId, label = "Publicar historia" }: { productId: string; label?: string }) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [publishing, setPublishing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    // Cambia en cada apertura para no mostrar una vista previa vieja (precio o foto cambiados)
    const [stamp, setStamp] = useState(0);

    function openModal() {
        setOpen(true);
        setError(null);
        setDone(false);
        setStamp(Date.now());
    }

    async function publish() {
        if (!confirm("¿Publicar esta historia en Instagram? Queda visible 24 horas para tus seguidores.")) return;
        setPublishing(true);
        setError(null);
        try {
            const res = await fetch("/api/admin/instagram/story", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error");
            setDone(true);
            router.refresh();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Error publicando");
        } finally {
            setPublishing(false);
        }
    }

    const preview = `/api/admin/instagram/image?productId=${productId}&format=story&t=${stamp}`;

    return (
        <>
            <button type="button" onClick={openModal} className={buttonClass.secondary}>
                {label}
            </button>
            {open && (
                <FormModal title="Publicar historia en Instagram">
                    {done ? (
                        <div className="flex flex-col gap-3">
                            <p className="text-sm text-green-400">¡Historia publicada! Dura 24 horas.</p>
                            <div className="flex justify-end">
                                <button type="button" onClick={() => setOpen(false)} className={buttonClass.primary}>
                                    Cerrar
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-col items-center gap-3">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={preview}
                                    alt="Vista previa de la historia"
                                    className="h-96 w-auto rounded-lg border border-gray-700 bg-gray-800"
                                />
                                <p className={hintClass}>
                                    Las historias por la API no admiten stickers ni links: la imagen pide responder la
                                    historia con la palabra y el bot manda el link por DM.
                                </p>
                            </div>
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
                                <button type="button" onClick={publish} disabled={publishing} className={buttonClass.primary}>
                                    {publishing ? "Publicando…" : "Publicar historia"}
                                </button>
                            </div>
                        </>
                    )}
                </FormModal>
            )}
        </>
    );
}
