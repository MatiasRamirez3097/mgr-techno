import { describe, expect, it } from "vitest";
import {
    buildTrackingUrl,
    normalizeTrackingCode,
    validateTrackingCode,
} from "@/lib/shipping/tracking";

const TEMPLATES = {
    andreaniTrackingUrl: "https://andreani.test/envio/{codigo}",
    viacargoTrackingUrl: "https://viacargo.test/?guia={codigo}",
};

describe("normalizeTrackingCode", () => {
    it("saca los espacios y trata el vacío como sin código", () => {
        expect(normalizeTrackingCode(" 3600 0001 2345 ")).toBe("360000012345");
        expect(normalizeTrackingCode("   ")).toBeNull();
        expect(normalizeTrackingCode(undefined)).toBeNull();
        expect(normalizeTrackingCode(123)).toBeNull();
    });
});

describe("validateTrackingCode", () => {
    it("acepta letras, números y guiones", () => {
        expect(validateTrackingCode("VC-12345ab")).toBeNull();
    });

    it("rechaza otros caracteres y los códigos muy largos", () => {
        expect(validateTrackingCode("abc/../x")).toMatch(/letras/);
        expect(validateTrackingCode("1".repeat(61))).toMatch(/60/);
    });
});

describe("buildTrackingUrl", () => {
    it("usa la plantilla del correo elegido", () => {
        expect(buildTrackingUrl("andreani", "360001", TEMPLATES)).toBe("https://andreani.test/envio/360001");
        expect(buildTrackingUrl("viacargo", "VC-9", TEMPLATES)).toBe("https://viacargo.test/?guia=VC-9");
    });

    it("sin código o sin seguimiento (cadetería, retiro) no hay link", () => {
        expect(buildTrackingUrl("andreani", null, TEMPLATES)).toBeNull();
        expect(buildTrackingUrl("local_shipping", "123", TEMPLATES)).toBeNull();
        expect(buildTrackingUrl("local_pickup", "123", TEMPLATES)).toBeNull();
    });

    it("una plantilla sin {codigo} no genera link", () => {
        expect(
            buildTrackingUrl("andreani", "1", { ...TEMPLATES, andreaniTrackingUrl: "https://andreani.test" }),
        ).toBeNull();
    });
});
