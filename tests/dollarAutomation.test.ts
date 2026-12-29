import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildDollarDigest, classifyAutomatic } from "@/lib/dollarAdjustment";
import { dollarSettingsSchema } from "@/lib/validators/dollarAdjustmentSchema";

const mocks = vi.hoisted(() => ({
    getDollarAutomation: vi.fn(),
    computeDollarAdjustments: vi.fn(),
    applyDollarAdjustment: vi.fn(),
    sendDiscordNotification: vi.fn(),
    exists: vi.fn(),
    updateOne: vi.fn(),
    lastNotifiedRate: null as number | null,
}));
vi.mock("@/lib/mongodb", () => ({ connectDB: vi.fn() }));
vi.mock("@/services/pricing/dollar/dollarSettings", () => ({ getDollarAutomation: mocks.getDollarAutomation }));
vi.mock("@/services/pricing/dollar/computeDollarAdjustments", () => ({
    computeDollarAdjustments: mocks.computeDollarAdjustments,
}));
vi.mock("@/services/pricing/dollar/applyDollarAdjustment", () => ({
    applyDollarAdjustment: mocks.applyDollarAdjustment,
}));
vi.mock("@/services/distributors/syncLock", () => ({
    acquireSyncLock: vi.fn(async () => true),
    releaseSyncLock: vi.fn(),
}));
vi.mock("@/lib/notifications/discord/sendDiscordNotification", () => ({
    sendDiscordNotification: mocks.sendDiscordNotification,
}));
vi.mock("@/models/DistributorSyncState", () => ({
    DistributorSyncStateModel: {
        exists: mocks.exists,
        updateOne: mocks.updateOne,
        findById: () => ({ lean: async () => ({ lastNotifiedRate: mocks.lastNotifiedRate }) }),
    },
}));

import { runAutomaticDollarAdjustment } from "@/services/pricing/dollar/runAutomaticDollarAdjustment";

const limits = { minPercent: 3, maxPercent: 10 };

describe("classifyAutomatic", () => {
    it("separa subas, bajas, chicas y frenadas", () => {
        expect(classifyAutomatic(0.03, limits)).toBe("apply");
        expect(classifyAutomatic(0.1, limits)).toBe("apply");
        expect(classifyAutomatic(0.029, limits)).toBe("small");
        expect(classifyAutomatic(-0.029, limits)).toBe("small");
        expect(classifyAutomatic(-0.03, limits)).toBe("down");
        expect(classifyAutomatic(-0.5, limits)).toBe("down");
        expect(classifyAutomatic(0.101, limits)).toBe("blocked");
    });
});

describe("buildDollarDigest", () => {
    const base = {
        rate: 1700, applied: 0, pending: 0, errors: [], proposedUps: 0, proposedDowns: 0, blocked: 0,
        maxPercent: 10, url: "u",
    };
    it("sin novedades no avisa", () => {
        expect(buildDollarDigest(base)).toBeNull();
    });
    it("detalla lo aplicado y lo que hay que revisar", () => {
        const text = buildDollarDigest({ ...base, applied: 5, proposedDowns: 2, blocked: 1 })!.description;
        expect(text).toContain("5 precio(s)");
        expect(text).toContain("2 precio(s) podrían bajar");
        expect(text).toContain("más de 10%");
    });
});

describe("configuración", () => {
    const parse = (automation: object) =>
        dollarSettingsSchema.safeParse({ general: true, categories: [], products: [], automation }).success;
    it("el freno tiene que ser mayor que la variación mínima", () => {
        expect(parse({ mode: "apply", minPercent: 3, maxPercent: 10 })).toBe(true);
        expect(parse({ mode: "apply", minPercent: 10, maxPercent: 10 })).toBe(false);
        expect(parse({ mode: "siempre", minPercent: 3, maxPercent: 10 })).toBe(false);
    });
});

describe("runAutomaticDollarAdjustment", () => {
    const now = new Date("2026-12-29T18:20:00-03:00");
    const adjustment = (id: string, rateChange: number) => ({ product: { _id: id, name: id }, rateChange });

    beforeEach(() => {
        vi.clearAllMocks();
        mocks.lastNotifiedRate = null;
        mocks.exists.mockResolvedValue(null);
        mocks.sendDiscordNotification.mockResolvedValue(undefined);
        mocks.getDollarAutomation.mockResolvedValue({ mode: "apply", ...limits });
        mocks.computeDollarAdjustments.mockResolvedValue({
            rate: { date: "2026-12-29", rate: 1700 },
            adjustments: [adjustment("sube", 0.05), adjustment("baja", -0.05), adjustment("salto", 0.4), adjustment("poco", 0.01)],
        });
        mocks.applyDollarAdjustment.mockResolvedValue({ adjustmentId: "a1", updated: 1, errors: [] });
    });

    it("apagado no hace nada", async () => {
        mocks.getDollarAutomation.mockResolvedValue({ mode: "off", ...limits });
        expect((await runAutomaticDollarAdjustment(now)).status).toBe("off");
        expect(mocks.computeDollarAdjustments).not.toHaveBeenCalled();
    });

    it("aplica sólo las subas dentro de los límites y marca el día como hecho", async () => {
        await runAutomaticDollarAdjustment(now);
        expect(mocks.applyDollarAdjustment).toHaveBeenCalledTimes(1);
        expect(mocks.applyDollarAdjustment.mock.calls[0][0]).toMatchObject({ rate: 1700, productIds: ["sube"] });
        expect(mocks.updateOne.mock.calls[0][1].$set).toEqual({ lastNotifiedRate: 1700, lastRateDate: "2026-12-29" });
    });

    it("en 'sólo avisar' no cambia precios", async () => {
        mocks.getDollarAutomation.mockResolvedValue({ mode: "notify", ...limits });
        await runAutomaticDollarAdjustment(now);
        expect(mocks.applyDollarAdjustment).not.toHaveBeenCalled();
        expect(mocks.sendDiscordNotification).toHaveBeenCalledTimes(1);
    });

    it("no repite el aviso si el dólar no se movió", async () => {
        mocks.getDollarAutomation.mockResolvedValue({ mode: "notify", ...limits });
        mocks.lastNotifiedRate = 1700;
        await runAutomaticDollarAdjustment(now);
        expect(mocks.sendDiscordNotification).not.toHaveBeenCalled();
    });

    it("una sola vez por día, y espera la cotización de las 17 hs de hoy", async () => {
        mocks.computeDollarAdjustments.mockResolvedValue({ rate: { date: "2026-12-28", rate: 1650 }, adjustments: [] });
        expect((await runAutomaticDollarAdjustment(now)).status).toBe("waiting_rate");
        mocks.exists.mockResolvedValue({ _id: "x" });
        expect((await runAutomaticDollarAdjustment(now)).status).toBe("done");
        expect(mocks.applyDollarAdjustment).not.toHaveBeenCalled();
    });

    it("si se apaga mientras corre, no sigue", async () => {
        mocks.getDollarAutomation
            .mockResolvedValueOnce({ mode: "apply", ...limits })
            .mockResolvedValueOnce({ mode: "notify", ...limits });
        expect((await runAutomaticDollarAdjustment(now)).status).toBe("stopped");
        expect(mocks.applyDollarAdjustment).not.toHaveBeenCalled();
    });
});
