"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FormSection } from "@/components/admin/ui/FormSection";
import { buttonClass, hintClass, inputClass, labelClass, selectClass, textareaClass } from "@/components/admin/ui/styles";
import {
    DEFAULT_DAILY_DEAL_CAPTION_TEMPLATE,
    DEFAULT_PRODUCT_CAPTION_TEMPLATE,
    MAX_HASHTAGS,
    parseHashtags,
} from "@/lib/instagram/caption";
import {
    DEFAULT_DM_DAILY_DEAL_TEMPLATE,
    DEFAULT_DM_PRODUCT_TEMPLATE,
    DEFAULT_PUBLIC_REPLY,
} from "@/lib/instagram/commentReply";
import { MAX_STORIES_INTERVAL_MINUTES, MIN_STORIES_INTERVAL_MINUTES } from "@/lib/instagram/storySchedule";
import type { InstagramSettingsDTO } from "@/types/shared/instagram";

interface CategoryOption {
    id: string;
    name: string;
    depth: number;
}

interface Row {
    categoryId: string;
    text: string;
}

const PRODUCT_PLACEHOLDERS = "{nombre} {marca} {precio} {precio_anterior} {descuento} {palabra} {hashtags}";
const DAILY_DEAL_PLACEHOLDERS = "{productos} {cantidad} {palabra} {hashtags}";
const DM_PRODUCT_PLACEHOLDERS = "{usuario} {nombre} {link}";
const DM_DAILY_DEAL_PLACEHOLDERS = "{usuario} {productos} {cantidad} {link_ofertas}";

/** Textarea con título, botón para volver al texto por defecto y ayuda. */
function TemplateField({
    id,
    label,
    value,
    onChange,
    defaultValue,
    hint,
    rows = 6,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    defaultValue: string;
    hint: string;
    rows?: number;
}) {
    return (
        <div>
            <div className="flex items-center justify-between gap-2">
                <label className={labelClass} htmlFor={id}>
                    {label}
                </label>
                <button
                    type="button"
                    onClick={() => onChange(defaultValue)}
                    className="text-xs text-gray-400 hover:text-white"
                >
                    Restaurar
                </button>
            </div>
            <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={rows} className={textareaClass} />
            <p className={hintClass}>{hint}</p>
        </div>
    );
}

export function InstagramSettingsForm({
    initialSettings,
    categories,
}: {
    initialSettings: InstagramSettingsDTO;
    categories: CategoryOption[];
}) {
    const router = useRouter();
    const [keyword, setKeyword] = useState(initialSettings.keyword);
    const [productTemplate, setProductTemplate] = useState(initialSettings.productCaptionTemplate);
    const [dailyDealTemplate, setDailyDealTemplate] = useState(initialSettings.dailyDealCaptionTemplate);
    const [defaultHashtags, setDefaultHashtags] = useState(initialSettings.defaultHashtags.join(" "));
    const [rows, setRows] = useState<Row[]>(
        initialSettings.categoryHashtags.map((c) => ({ categoryId: c.categoryId, text: c.hashtags.join(" ") })),
    );
    const [autoPublish, setAutoPublish] = useState(initialSettings.autoPublishDailyDeals);
    const [autoStories, setAutoStories] = useState(initialSettings.autoPublishDailyDealStories);
    const [aiHashtags, setAiHashtags] = useState(initialSettings.aiHashtags);
    const [storiesStartTime, setStoriesStartTime] = useState(initialSettings.storiesStartTime);
    const [storiesInterval, setStoriesInterval] = useState(String(initialSettings.storiesIntervalMinutes));
    const [autoReply, setAutoReply] = useState(initialSettings.autoReplyEnabled);
    const [dmProductTemplate, setDmProductTemplate] = useState(initialSettings.dmProductTemplate);
    const [dmDailyDealTemplate, setDmDailyDealTemplate] = useState(initialSettings.dmDailyDealTemplate);
    const [publicReply, setPublicReply] = useState(initialSettings.publicReplyTemplate);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const parsedDefault = useMemo(() => parseHashtags(defaultHashtags), [defaultHashtags]);
    const usedCategories = new Set(rows.map((r) => r.categoryId));

    async function save() {
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/instagram/settings", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    keyword,
                    productCaptionTemplate: productTemplate,
                    dailyDealCaptionTemplate: dailyDealTemplate,
                    defaultHashtags: parsedDefault,
                    categoryHashtags: rows
                        .filter((r) => r.categoryId)
                        .map((r) => ({ categoryId: r.categoryId, hashtags: parseHashtags(r.text) })),
                    autoPublishDailyDeals: autoPublish,
                    autoPublishDailyDealStories: autoStories,
                    aiHashtags,
                    storiesStartTime,
                    storiesIntervalMinutes: Number(storiesInterval),
                    autoReplyEnabled: autoReply,
                    dmProductTemplate,
                    dmDailyDealTemplate,
                    publicReplyTemplate: publicReply,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error");
            setKeyword(data.settings.keyword);
            setDefaultHashtags(data.settings.defaultHashtags.join(" "));
            setMessage({ type: "success", text: "Configuración guardada." });
            router.refresh();
        } catch (e) {
            setMessage({ type: "error", text: e instanceof Error ? e.message : "Error guardando" });
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <FormSection title="Descripción de los posts">
                <div className="flex flex-col gap-4">
                    <div className="max-w-xs">
                        <label className={labelClass} htmlFor="ig-keyword">
                            Palabra para comentar
                        </label>
                        <input
                            id="ig-keyword"
                            value={keyword}
                            onChange={(e) => setKeyword(e.target.value.replace(/\s/g, ""))}
                            className={inputClass}
                        />
                        <p className={hintClass}>
                            La gente la comenta para recibir el link por DM. Va en la imagen y en {"{palabra}"}.
                        </p>
                    </div>
                    <div>
                        <div className="flex items-center justify-between gap-2">
                            <label className={labelClass} htmlFor="ig-product-template">
                                Plantilla de un producto
                            </label>
                            <button
                                type="button"
                                onClick={() => setProductTemplate(DEFAULT_PRODUCT_CAPTION_TEMPLATE)}
                                className="text-xs text-gray-400 hover:text-white"
                            >
                                Restaurar
                            </button>
                        </div>
                        <textarea
                            id="ig-product-template"
                            value={productTemplate}
                            onChange={(e) => setProductTemplate(e.target.value)}
                            rows={8}
                            className={textareaClass}
                        />
                        <p className={hintClass}>Marcadores: {PRODUCT_PLACEHOLDERS}</p>
                    </div>
                    <div>
                        <div className="flex items-center justify-between gap-2">
                            <label className={labelClass} htmlFor="ig-deal-template">
                                Plantilla de las ofertas del día (carrusel)
                            </label>
                            <button
                                type="button"
                                onClick={() => setDailyDealTemplate(DEFAULT_DAILY_DEAL_CAPTION_TEMPLATE)}
                                className="text-xs text-gray-400 hover:text-white"
                            >
                                Restaurar
                            </button>
                        </div>
                        <textarea
                            id="ig-deal-template"
                            value={dailyDealTemplate}
                            onChange={(e) => setDailyDealTemplate(e.target.value)}
                            rows={8}
                            className={textareaClass}
                        />
                        <p className={hintClass}>Marcadores: {DAILY_DEAL_PLACEHOLDERS}</p>
                    </div>
                </div>
            </FormSection>

            <FormSection
                title="Hashtags"
                description={`Hasta ${MAX_HASHTAGS} por post o historia, sin repetir. ${
                    aiHashtags && initialSettings.aiHashtagsAvailable
                        ? "Van primero los generales, después los que sugiere la IA y, si falta completar, los de la categoría."
                        : "Van primero los de la categoría del producto (y sus categorías superiores) y después los generales."
                }`}
            >
                <div className="flex flex-col gap-4">
                    <label className="flex items-start gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={aiHashtags}
                            onChange={(e) => setAiHashtags(e.target.checked)}
                            className="mt-1 h-5 w-5 accent-brand"
                        />
                        <span>
                            <span className="block text-sm text-gray-200">Completar con hashtags sugeridos por IA</span>
                            <span className={hintClass}>
                                {initialSettings.aiHashtagsAvailable
                                    ? "Según el producto, la marca y la categoría. Se guardan por producto, así que el mismo post repite los mismos; en la vista previa los podés cambiar antes de publicar."
                                    : "Falta la variable ANTHROPIC_API_KEY en el servidor: mientras tanto se usan los generales y los de la categoría."}
                            </span>
                        </span>
                    </label>
                    <div>
                        <label className={labelClass} htmlFor="ig-hashtags">
                            Generales
                        </label>
                        <textarea
                            id="ig-hashtags"
                            value={defaultHashtags}
                            onChange={(e) => setDefaultHashtags(e.target.value)}
                            rows={3}
                            placeholder="#mgrtechno #hardware #rosario"
                            className={textareaClass}
                        />
                        <p className={hintClass}>
                            {parsedDefault.length} hashtags
                            {aiHashtags && initialSettings.aiHashtagsAvailable
                                ? ` (van siempre; la IA completa ${Math.max(0, MAX_HASHTAGS - parsedDefault.length)}).`
                                : "."}
                        </p>
                    </div>
                    <div>
                        <span className={labelClass}>Por categoría</span>
                        <div className="flex flex-col gap-2">
                            {rows.map((row, index) => (
                                <div key={index} className="flex flex-col sm:flex-row gap-2">
                                    <select
                                        value={row.categoryId}
                                        onChange={(e) =>
                                            setRows(rows.map((r, i) => (i === index ? { ...r, categoryId: e.target.value } : r)))
                                        }
                                        className={`${selectClass} sm:w-64`}
                                        aria-label="Categoría"
                                    >
                                        <option value="">Elegí una categoría…</option>
                                        {categories
                                            .filter((c) => c.id === row.categoryId || !usedCategories.has(c.id))
                                            .map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    {"  ".repeat(c.depth)}
                                                    {c.name}
                                                </option>
                                            ))}
                                    </select>
                                    <input
                                        value={row.text}
                                        onChange={(e) =>
                                            setRows(rows.map((r, i) => (i === index ? { ...r, text: e.target.value } : r)))
                                        }
                                        placeholder="#placadevideo #gpu"
                                        className={inputClass}
                                        aria-label="Hashtags de la categoría"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setRows(rows.filter((_, i) => i !== index))}
                                        className="text-xs text-gray-400 hover:text-red-400 sm:px-2"
                                    >
                                        Quitar
                                    </button>
                                </div>
                            ))}
                        </div>
                        <button
                            type="button"
                            onClick={() => setRows([...rows, { categoryId: "", text: "" }])}
                            className={`${buttonClass.secondary} mt-2`}
                        >
                            Agregar categoría
                        </button>
                    </div>
                </div>
            </FormSection>

            <FormSection title="Ofertas del día">
                <label className="flex items-start gap-3 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={autoPublish}
                        onChange={(e) => setAutoPublish(e.target.checked)}
                        className="mt-1 h-5 w-5 accent-brand"
                    />
                    <span>
                        <span className="block text-sm text-gray-200">Publicar el carrusel automáticamente cada día</span>
                        <span className="block text-sm text-gray-400 mt-0.5">
                            Apenas se generan las ofertas (00:30, o en la hora siguiente si se generaron más tarde), con
                            la plantilla de arriba. Si ya publicaste el de hoy a mano, no lo repite.
                        </span>
                    </span>
                </label>
                <div className="mt-5 border-t border-gray-800 pt-4 flex flex-col gap-4">
                    <label className="flex items-start gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={autoStories}
                            onChange={(e) => setAutoStories(e.target.checked)}
                            className="mt-1 h-5 w-5 accent-brand"
                        />
                        <span>
                            <span className="block text-sm text-gray-200">
                                Publicar las historias automáticamente cada día
                            </span>
                            <span className="block text-sm text-gray-400 mt-0.5">
                                Una historia por producto de la oferta, desde la hora de inicio y separadas por el
                                intervalo: así la cuenta vuelve a aparecer primero en las historias varias veces en el
                                día. También se pueden programar a mano desde la pestaña Métricas.
                            </span>
                        </span>
                    </label>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:max-w-md">
                        <div>
                            <label className={labelClass} htmlFor="ig-stories-start">
                                Hora de la primera historia
                            </label>
                            <input
                                id="ig-stories-start"
                                type="time"
                                value={storiesStartTime}
                                onChange={(e) => setStoriesStartTime(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass} htmlFor="ig-stories-interval">
                                Minutos entre historias
                            </label>
                            <input
                                id="ig-stories-interval"
                                type="number"
                                min={MIN_STORIES_INTERVAL_MINUTES}
                                max={MAX_STORIES_INTERVAL_MINUTES}
                                step={5}
                                value={storiesInterval}
                                onChange={(e) => setStoriesInterval(e.target.value)}
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <p className={hintClass}>
                        Hora de Argentina. Las que caerían después de que termine la oferta no se publican.
                    </p>
                </div>
            </FormSection>

            <FormSection
                title="Respuesta a los comentarios"
                description={`Cuando alguien comenta «${keyword || "la palabra"}» en un post publicado desde acá, le llega el link por mensaje directo. Meta permite un solo mensaje por comentario, dentro de los 7 días, y sólo texto: el link va escrito.`}
            >
                <div className="flex flex-col gap-4">
                    <label className="flex items-start gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={autoReply}
                            onChange={(e) => setAutoReply(e.target.checked)}
                            className="mt-1 h-5 w-5 accent-brand"
                        />
                        <span>
                            <span className="block text-sm text-gray-200">Responder automáticamente</span>
                            <span className="block text-sm text-gray-400 mt-0.5">
                                Desactivalo para dejar de mandar mensajes sin tocar la configuración de Meta.
                            </span>
                        </span>
                    </label>
                    <TemplateField
                        id="ig-dm-product"
                        label="Mensaje para un producto"
                        value={dmProductTemplate}
                        onChange={setDmProductTemplate}
                        defaultValue={DEFAULT_DM_PRODUCT_TEMPLATE}
                        hint={`Marcadores: ${DM_PRODUCT_PLACEHOLDERS}`}
                    />
                    <TemplateField
                        id="ig-dm-deals"
                        label="Mensaje para las ofertas del día"
                        value={dmDailyDealTemplate}
                        onChange={setDmDailyDealTemplate}
                        defaultValue={DEFAULT_DM_DAILY_DEAL_TEMPLATE}
                        hint={`Marcadores: ${DM_DAILY_DEAL_PLACEHOLDERS}. {productos} es un renglón con link por producto; si el mensaje pasa el límite de Meta (1000 bytes), se sacan productos del final.`}
                    />
                    <TemplateField
                        id="ig-public-reply"
                        label="Respuesta pública al comentario"
                        value={publicReply}
                        onChange={setPublicReply}
                        defaultValue={DEFAULT_PUBLIC_REPLY}
                        hint="Marcador: {usuario}. Dejala vacía para no responder en público."
                        rows={2}
                    />
                </div>
            </FormSection>

            <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={save} disabled={saving} className={buttonClass.primary}>
                    {saving ? "Guardando…" : "Guardar configuración"}
                </button>
                {message && (
                    <p className={`text-sm ${message.type === "success" ? "text-green-400" : "text-red-400"}`}>
                        {message.text}
                    </p>
                )}
            </div>
        </div>
    );
}
