import { describe, expect, it } from "vitest";
import {
    DEFAULT_DAILY_DEAL_CAPTION_TEMPLATE,
    DEFAULT_PRODUCT_CAPTION_TEMPLATE,
    brandHashtagsFor,
    collectHashtags,
    countHashtags,
    dailyDealCaptionValues,
    normalizeHashtag,
    parseHashtags,
    productCaptionValues,
    renderCaption,
    validateCaption,
} from "@/lib/instagram/caption";

describe("hashtags", () => {
    it("normaliza: con #, sin espacios ni signos, conserva tildes y ñ", () => {
        expect(normalizeHashtag("placa de video")).toBe("#placadevideo");
        expect(normalizeHashtag("##Rosario!")).toBe("#Rosario");
        expect(normalizeHashtag("diseño_gráfico")).toBe("#diseño_gráfico");
        expect(normalizeHashtag("  # ")).toBeNull();
    });

    it("separa por espacios, comas y saltos de línea, sin repetidos", () => {
        expect(parseHashtags("#gamer, #PC\n#pc rosario")).toEqual(["#gamer", "#PC", "#rosario"]);
    });

    it("suma los de la categoría y sus superiores antes de los generales, hasta 5", () => {
        const tree = [
            { id: "hw", parentId: null },
            { id: "gpu", parentId: "hw" },
            { id: "perif", parentId: null },
        ];
        const categoryHashtags = new Map([
            ["gpu", ["#placadevideo", "#gpu"]],
            ["hw", ["#hardware"]],
        ]);
        expect(
            collectHashtags({ defaultHashtags: ["#mgrtechno", "#GPU"], categoryHashtags, productCategoryIds: ["gpu"], tree }),
        ).toEqual(["#placadevideo", "#gpu", "#hardware", "#mgrtechno"]);

        const many = Array.from({ length: 40 }, (_, i) => `#tag${i}`);
        expect(collectHashtags({ defaultHashtags: many, categoryHashtags, productCategoryIds: [], tree })).toHaveLength(5);
    });

    it("con hashtags del día: generales, del día, marca y categorías para completar", () => {
        const tree = [{ id: "gpu", parentId: null }];
        const categoryHashtags = new Map([["gpu", ["#placadevideo", "#gpu"]]]);
        expect(
            collectHashtags({
                defaultHashtags: ["#mgrtechno"],
                dailyHashtags: ["#rtx4060", "#gpu"],
                brandHashtags: ["#asus"],
                categoryHashtags,
                productCategoryIds: ["gpu"],
                tree,
            }),
        ).toEqual(["#mgrtechno", "#rtx4060", "#gpu", "#asus", "#placadevideo"]);
        // Sin marca también ponen primero los generales
        expect(
            collectHashtags({ defaultHashtags: ["#mgrtechno"], dailyHashtags: ["#rtx4060"], categoryHashtags, productCategoryIds: ["gpu"], tree }),
        ).toEqual(["#mgrtechno", "#rtx4060", "#placadevideo", "#gpu"]);
    });

    it("con marca: generales, después las marcas y las categorías sólo para completar", () => {
        const tree = [{ id: "gpu", parentId: null }];
        const categoryHashtags = new Map([["gpu", ["#placadevideo", "#gpu"]]]);
        expect(
            collectHashtags({
                defaultHashtags: ["#mgrtechno"],
                brandHashtags: brandHashtagsFor(["ASUS", null, "Asus", "Cooler Master"]),
                categoryHashtags,
                productCategoryIds: ["gpu"],
                tree,
            }),
        ).toEqual(["#mgrtechno", "#asus", "#coolermaster", "#placadevideo", "#gpu"]);
    });
});

describe("renderCaption", () => {
    it("arma la descripción de un producto en oferta", () => {
        const values = productCaptionValues(
            { name: "Fuente 650W", price: 117_000, regularPrice: 130_000 },
            "COMPRAR",
            ["#fuente", "#pc"],
        );
        expect(renderCaption(DEFAULT_PRODUCT_CAPTION_TEMPLATE, values)).toBe(
            [
                "Fuente 650W",
                "",
                "💲 $117.000 (antes $130.000, -10%)",
                "",
                "👉 Comentá COMPRAR y te mandamos el link por DM 📩",
                "",
                "#fuente #pc",
            ].join("\n"),
        );
    });

    it("sin oferta no muestra el precio anterior; sin hashtags no deja líneas de más", () => {
        const values = productCaptionValues({ name: "Mouse", price: 20_000, regularPrice: null }, "QUIERO", []);
        const caption = renderCaption(DEFAULT_PRODUCT_CAPTION_TEMPLATE, values);
        expect(caption).toContain("💲 $20.000\n");
        expect(caption.endsWith("📩")).toBe(true);
        expect(caption).not.toMatch(/\n{3}/);
    });

    it("deja los marcadores desconocidos como están", () => {
        expect(renderCaption("Hola {nombre} {otro}", { nombre: "Ana" })).toBe("Hola Ana {otro}");
    });

    it("lista los productos del carrusel de ofertas del día", () => {
        const values = dailyDealCaptionValues(
            [
                { name: "A", price: 90, regularPrice: 100 },
                { name: "B", price: 50, regularPrice: null },
            ],
            "COMPRAR",
            ["#ofertas"],
        );
        expect(renderCaption(DEFAULT_DAILY_DEAL_CAPTION_TEMPLATE, values)).toContain("• A: $90 (-10%)\n• B: $50");
    });
});

describe("validateCaption", () => {
    it("controla el largo y la cantidad de hashtags", () => {
        expect(validateCaption("Hola #a #b")).toBeNull();
        expect(countHashtags("Hola #a #b #ñandú")).toBe(3);
        expect(validateCaption("x".repeat(2201))).toMatch(/2200/);
        expect(validateCaption(Array.from({ length: 5 }, (_, i) => `#t${i}`).join(" "))).toBeNull();
        expect(validateCaption(Array.from({ length: 6 }, (_, i) => `#t${i}`).join(" "))).toMatch(/como mucho 5/);
        expect(validateCaption("   ")).toMatch(/vacía/);
    });
});
