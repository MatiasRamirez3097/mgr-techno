import { describe, expect, it } from "vitest";
import {
    DEFAULT_MAINTENANCE_SETTINGS,
    getReturnLabel,
    isOpenDuringMaintenance,
} from "@/lib/maintenance/maintenance";
import { maintenanceSettingsSchema } from "@/lib/validators/storeSettingsSchema";
import { mapMaintenanceSettings } from "@/services/settings/getMaintenanceSettings";

describe("getReturnLabel", () => {
    // 22:30 del 4 de enero en Argentina (ya es 5 en UTC)
    const now = new Date("2027-01-05T01:30:00Z");

    it("muestra el día de vuelta", () => {
        expect(getReturnLabel("2027-01-05", now)).toBe("Volvemos el martes 5 de enero");
    });

    it("usa el día de Argentina", () => {
        expect(getReturnLabel("2027-01-04", now)).toBe("Volvemos hoy");
    });

    it("sin fecha o con una pasada no promete un día", () => {
        expect(getReturnLabel("", now)).toBe("Volvemos pronto");
        expect(getReturnLabel("2026-10-01", now)).toBe("Volvemos pronto");
    });
});

describe("isOpenDuringMaintenance", () => {
    it("deja entrar a la cuenta y volver de Mercado Pago", () => {
        expect(isOpenDuringMaintenance("/login")).toBe(true);
        expect(isOpenDuringMaintenance("/checkout/success")).toBe(true);
    });

    it("cierra el resto", () => {
        for (const p of ["/", "/productos", "/checkout", "/login-falso"]) {
            expect(isOpenDuringMaintenance(p)).toBe(false);
        }
    });
});

describe("configuración de mantenimiento", () => {
    it("sin nada guardado está apagado y con los textos por defecto", () => {
        expect(mapMaintenanceSettings(null)).toEqual(DEFAULT_MAINTENANCE_SETTINGS);
    });

    it("respeta el texto de contacto vacío", () => {
        expect(mapMaintenanceSettings({ maintenance: { contactText: "" } }).contactText).toBe("");
    });

    it("valida textos y fecha", () => {
        const ok = (extra: object) =>
            maintenanceSettingsSchema.safeParse({ ...DEFAULT_MAINTENANCE_SETTINGS, ...extra }).success;
        expect(ok({ returnDate: "2027-01-05" })).toBe(true);
        expect(ok({ title: " " })).toBe(false);
        expect(ok({ returnDate: "2027-02-31" })).toBe(false);
        expect(ok({ returnDate: "05/01/2027" })).toBe(false);
    });
});
