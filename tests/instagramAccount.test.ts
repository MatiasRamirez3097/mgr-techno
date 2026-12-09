import { describe, expect, it } from "vitest";
import { pickInstagramAccount } from "@/services/instagram/instagramAccess";

const tienda = { id: "17841400000000001", username: "mgrtechno" };
const otra = { id: "17841400000000002", username: "otra" };

describe("pickInstagramAccount", () => {
    it("usa la única cuenta asignada al token", () => {
        expect(pickInstagramAccount([tienda])).toEqual(tienda);
    });

    it("con INSTAGRAM_USER_ID elige esa cuenta", () => {
        expect(pickInstagramAccount([otra, tienda], tienda.id)).toEqual(tienda);
        expect(() => pickInstagramAccount([otra], tienda.id)).toThrow(/no está asignada/);
    });

    it("no adivina con varias cuentas ni sigue sin ninguna", () => {
        expect(() => pickInstagramAccount([tienda, otra])).toThrow(/@mgrtechno, @otra/);
        expect(() => pickInstagramAccount([])).toThrow(/ninguna cuenta/);
    });
});
