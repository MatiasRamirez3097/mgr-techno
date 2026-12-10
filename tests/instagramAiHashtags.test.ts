import { describe, expect, it } from "vitest";
import { aiHashtagCacheKey, buildHashtagPrompt, cleanAiHashtags } from "@/lib/instagram/aiHashtags";

describe("hashtags con IA", () => {
    it("arma el pedido con el producto, la cantidad y los fijos", () => {
        const prompt = buildHashtagPrompt(
            [{ name: "Placa de video RTX 4060", brand: "ASUS", categories: ["Hardware", "Placas de video"] }],
            4,
            ["#mgrtechno"],
        );
        expect(prompt).toContain("Placa de video RTX 4060 · marca ASUS · categoría Hardware > Placas de video");
        expect(prompt).toContain("no los repitas: #mgrtechno");
        expect(prompt).toContain("exactamente 4 hashtags");
    });

    it("con varios productos pide que cubran el conjunto", () => {
        const prompt = buildHashtagPrompt(
            [
                { name: "Gabinete A", brand: null, categories: [] },
                { name: "Fuente B", brand: null, categories: [] },
            ],
            5,
            [],
        );
        expect(prompt).toContain("2 productos");
        expect(prompt).not.toContain("no los repitas");
    });

    it("limpia la respuesta: normaliza, sin repetidos ni fijos, hasta la cantidad", () => {
        expect(
            cleanAiHashtags(["rtx 4060", "#RTX4060", "#MgrTechno", "#pc-gamer", "#hardware", "#extra"], 3, ["#mgrtechno"]),
        ).toEqual(["#rtx4060", "#pcgamer", "#hardware"]);
    });

    it("la clave del caché no depende del orden de los productos ni de los fijos", () => {
        expect(aiHashtagCacheKey(["b", "a"], 4, ["#Uno", "#dos"])).toBe(aiHashtagCacheKey(["a", "b"], 4, ["#dos", "#uno"]));
        expect(aiHashtagCacheKey(["a"], 4, [])).not.toBe(aiHashtagCacheKey(["a"], 5, []));
    });
});
