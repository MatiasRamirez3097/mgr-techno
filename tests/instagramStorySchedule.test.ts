import { describe, expect, it } from "vitest";
import { isStoriesStartReached, scheduleTimes, storeDateTime, storeTime } from "@/lib/instagram/storySchedule";
import { instagramSettingsSchema } from "@/lib/validators/instagramSchema";
import { mapInstagramSettings } from "@/services/instagram/getInstagramSettings";

describe("horarios de las historias", () => {
    it("la hora de la tienda es UTC-3", () => {
        expect(storeDateTime("2026-12-10", "10:00").toISOString()).toBe("2026-12-10T13:00:00.000Z");
        expect(storeTime(new Date("2026-12-10T13:05:00Z"))).toBe("10:05");
    });

    it("desde la hora de inicio, una cada intervalo", () => {
        const times = scheduleTimes({
            date: "2026-12-10",
            startTime: "10:00",
            intervalMinutes: 45,
            count: 3,
            now: new Date("2026-12-10T09:00:00Z"),
        });
        expect(times.map(storeTime)).toEqual(["10:00", "10:45", "11:30"]);
    });

    it("si la hora de inicio ya pasó, o es a mano, arranca ahora", () => {
        const now = new Date("2026-12-10T15:20:00Z"); // 12:20 en Argentina
        const late = scheduleTimes({ date: "2026-12-10", startTime: "10:00", intervalMinutes: 60, count: 2, now });
        expect(late.map(storeTime)).toEqual(["12:20", "13:20"]);
        const early = new Date("2026-12-10T10:00:00Z"); // 07:00
        const manual = scheduleTimes({
            date: "2026-12-10",
            startTime: "10:00",
            intervalMinutes: 30,
            count: 2,
            now: early,
            startNow: true,
        });
        expect(manual.map(storeTime)).toEqual(["07:00", "07:30"]);
    });

    it("sabe si ya es la hora de empezar", () => {
        expect(isStoriesStartReached("2026-12-10", "10:00", new Date("2026-12-10T12:59:00Z"))).toBe(false);
        expect(isStoriesStartReached("2026-12-10", "10:00", new Date("2026-12-10T13:00:00Z"))).toBe(true);
    });
});

describe("configuración de las historias", () => {
    const base = { ...mapInstagramSettings(null) };

    it("valores por defecto", () => {
        expect(base.autoPublishDailyDealStories).toBe(false);
        expect(base.storiesStartTime).toBe("10:00");
        expect(base.storiesIntervalMinutes).toBe(60);
    });

    it("valida la hora y el intervalo", () => {
        expect(instagramSettingsSchema.safeParse({ ...base, storiesStartTime: "25:00" }).success).toBe(false);
        expect(instagramSettingsSchema.safeParse({ ...base, storiesIntervalMinutes: 5 }).success).toBe(false);
        expect(instagramSettingsSchema.safeParse({ ...base, storiesIntervalMinutes: "90" }).success).toBe(true);
    });
});
