import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
    MAX_DM_BYTES,
    buildDailyDealDm,
    buildProductDm,
    buildPublicReply,
    containsKeyword,
    isValidMetaSignature,
    parseCommentEvents,
    parseStoryReplyEvents,
} from "@/lib/instagram/commentReply";
import {
    DAILY_DEALS_PATH,
    LINK_CODE_LENGTH,
    generateLinkCode,
    isValidLinkCode,
    linkDestination,
    productPath,
    shortLink,
} from "@/lib/instagram/shortLinks";
import { instagramSettingsSchema } from "@/lib/validators/instagramSchema";
import { mapInstagramSettings } from "@/services/instagram/getInstagramSettings";

describe("containsKeyword", () => {
    it("acepta la palabra con mayúsculas, tildes, signos y acompañada", () => {
        expect(containsKeyword("COMPRAR", "COMPRAR")).toBe(true);
        expect(containsKeyword("¡Comprár! 🔥", "COMPRAR")).toBe(true);
        expect(containsKeyword("quiero comprar esto", "COMPRAR")).toBe(true);
    });

    it("no acepta otras palabras ni comentarios vacíos", () => {
        expect(containsKeyword("comprarlo", "COMPRAR")).toBe(false);
        expect(containsKeyword("precio?", "COMPRAR")).toBe(false);
        expect(containsKeyword("", "COMPRAR")).toBe(false);
    });
});

describe("mensajes", () => {
    it("el DM de un producto lleva el link corto", () => {
        const link = shortLink("Ab3dE9x");
        const text = buildProductDm("Hola @{usuario}: {nombre} {link}", { name: "RTX 5060", link }, "juan");
        expect(text).toBe("Hola @juan: RTX 5060 https://mgrtechno.com.ar/ig/Ab3dE9x");
        expect(text).not.toContain("utm_");
    });

    it("el DM de las ofertas del día saca productos del final para entrar en el límite", () => {
        const products = Array.from({ length: 10 }, (_, i) => ({
            name: `Producto con un nombre bastante largo y descriptivo, con todas sus características técnicas, número ${i + 1}`,
            link: shortLink(generateLinkCode()),
        }));
        const text = buildDailyDealDm(
            "Ofertas:\n{productos}\nTodas: {link_ofertas}",
            products,
            shortLink("Todas23"),
            "ana",
        );
        expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(MAX_DM_BYTES);
        expect(text).toContain("número 1:");
        expect(text).not.toContain("número 10:");
        expect(text).toContain("Todas: https://mgrtechno.com.ar/ig/Todas23");
    });

    it("recorta sin partir caracteres", () => {
        const text = buildProductDm("😀".repeat(400) + " {link}", { name: "x", link: shortLink("Ab3dE9x") }, "u");
        expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(MAX_DM_BYTES);
        expect(text.endsWith("…")).toBe(true);
        expect(text).not.toContain("�");
    });

    it("respuesta pública con el usuario", () => {
        expect(buildPublicReply("¡Listo @{usuario}!", "juan")).toBe("¡Listo @juan!");
    });
});

describe("parseCommentEvents", () => {
    it("lee el formato del inicio de sesión unificado (comment_id)", () => {
        const events = parseCommentEvents({
            object: "instagram",
            entry: [
                {
                    id: "178400",
                    time: 1,
                    changes: [
                        {
                            field: "comments",
                            value: {
                                comment_id: "c1",
                                text: "COMPRAR",
                                from: { id: "u1", username: "juan" },
                                media: { id: "m1", media_product_type: "FEED" },
                            },
                        },
                        { field: "mentions", value: { comment_id: "c2" } },
                    ],
                },
            ],
        });
        expect(events).toEqual([
            {
                accountId: "178400",
                commentId: "c1",
                text: "COMPRAR",
                fromId: "u1",
                username: "juan",
                mediaId: "m1",
                parentId: null,
            },
        ]);
    });

    it("también acepta value.id y descarta lo que no es de Instagram", () => {
        const events = parseCommentEvents({
            object: "instagram",
            entry: [{ id: "1", changes: [{ field: "comments", value: { id: "c9", parent_id: "c1" } }] }],
        });
        expect(events[0]).toMatchObject({ commentId: "c9", parentId: "c1", text: "", fromId: null });
        expect(parseCommentEvents({ object: "page", entry: [] })).toEqual([]);
        expect(parseCommentEvents(null)).toEqual([]);
    });
});

describe("isValidMetaSignature", () => {
    const body = JSON.stringify({ object: "instagram", entry: [] });
    const sign = (secret: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

    it("valida la firma con el App Secret", () => {
        expect(isValidMetaSignature(body, sign("secreto"), "secreto")).toBe(true);
    });

    it("rechaza otra clave, otro cuerpo o cabecera inválida", () => {
        expect(isValidMetaSignature(body, sign("otro"), "secreto")).toBe(false);
        expect(isValidMetaSignature(body + " ", sign("secreto"), "secreto")).toBe(false);
        expect(isValidMetaSignature(body, null, "secreto")).toBe(false);
        expect(isValidMetaSignature(body, "sha256=zz", "secreto")).toBe(false);
    });
});

describe("configuración de respuestas", () => {
    it("por defecto responde y deja vacía la respuesta pública sólo si se guardó vacía", () => {
        const defaults = mapInstagramSettings(null);
        expect(defaults.autoReplyEnabled).toBe(true);
        expect(defaults.publicReplyTemplate).toContain("{usuario}");
        expect(mapInstagramSettings({ publicReplyTemplate: "" }).publicReplyTemplate).toBe("");
    });

    it("el esquema acepta la respuesta pública vacía pero no el DM vacío", () => {
        const base = { ...mapInstagramSettings(null), categoryHashtags: [] };
        expect(instagramSettingsSchema.safeParse({ ...base, publicReplyTemplate: "" }).success).toBe(true);
        expect(instagramSettingsSchema.safeParse({ ...base, dmProductTemplate: " " }).success).toBe(false);
    });
});

describe("links cortos", () => {
    it("genera códigos válidos y sin caracteres confusos", () => {
        for (let i = 0; i < 200; i++) {
            const code = generateLinkCode();
            expect(code).toHaveLength(LINK_CODE_LENGTH);
            expect(isValidLinkCode(code)).toBe(true);
            expect(code).not.toMatch(/[01OIl]/);
        }
    });

    it("rechaza códigos que no son de un link", () => {
        expect(isValidLinkCode("abc")).toBe(false);
        expect(isValidLinkCode("Ab3dE9x/../")).toBe(false);
        expect(isValidLinkCode("Ab0dE9x")).toBe(false);
        expect(isValidLinkCode(undefined)).toBe(false);
    });

    it("el link corto es corto y el destino lleva las UTM", () => {
        expect(shortLink("Ab3dE9x")).toBe("https://mgrtechno.com.ar/ig/Ab3dE9x");
        expect(linkDestination(productPath("rtx 5060"))).toBe(
            "/productos/rtx%205060?utm_source=instagram&utm_medium=dm&utm_campaign=comentario",
        );
        expect(linkDestination(`${DAILY_DEALS_PATH}?x=1`)).toBe(
            "/ofertas-del-dia?x=1&utm_source=instagram&utm_medium=dm&utm_campaign=comentario",
        );
    });
});

describe("respuestas a historias", () => {
    it("lee reply_to.story e ignora ecos y mensajes sueltos", () => {
        const events = parseStoryReplyEvents({
            object: "instagram",
            entry: [
                {
                    id: "178400",
                    time: 1,
                    messaging: [
                        {
                            sender: { id: "IGSID1" },
                            recipient: { id: "178400" },
                            message: { mid: "m1", text: "COMPRAR", reply_to: { story: { id: "S1", url: "x" } } },
                        },
                        { sender: { id: "178400" }, message: { mid: "m2", text: "hola", is_echo: true } },
                        { sender: { id: "IGSID2" }, message: { mid: "m3", text: "COMPRAR" } },
                    ],
                },
            ],
        });
        expect(events).toEqual([{ accountId: "178400", messageId: "m1", fromId: "IGSID1", text: "COMPRAR", storyId: "S1" }]);
    });

    it("sin usuario, el saludo no queda con una @ suelta", () => {
        const text = buildProductDm("¡Hola @{usuario}! 👋 Acá tenés {nombre}: {link}", { name: "RTX", link: "L" }, "");
        expect(text).toBe("¡Hola! 👋 Acá tenés RTX: L");
    });
});
