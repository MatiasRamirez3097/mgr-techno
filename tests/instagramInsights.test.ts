import { describe, expect, it } from "vitest";
import {
    EMPTY_FUNNEL,
    isPermissionError,
    parseInsights,
    sumFunnels,
    sumInsight,
    EMPTY_INSIGHTS,
} from "@/lib/instagram/insights";

describe("parseInsights", () => {
    it("lee values[0].value y total_value, e ignora métricas que no se pidieron", () => {
        const parsed = parseInsights({
            data: [
                { name: "reach", period: "lifetime", values: [{ value: 1200 }] },
                { name: "views", total_value: { value: 3400 } },
                { name: "saved", values: [{ value: 0 }] },
                { name: "follows", values: [{ value: 3 }] },
            ],
        });
        expect(parsed).toEqual({ reach: 1200, views: 3400, saved: 0 });
    });

    it("tolera respuestas vacías o raras", () => {
        expect(parseInsights(null)).toEqual({});
        expect(parseInsights({ data: "x" })).toEqual({});
        expect(parseInsights({ data: [{ name: "shares", values: [{ value: "12" }] }] })).toEqual({ shares: null });
    });
});

describe("isPermissionError", () => {
    it("reconoce los códigos y mensajes de permisos de Meta", () => {
        expect(isPermissionError(10, "Application does not have permission")).toBe(true);
        expect(isPermissionError(200, "x")).toBe(true);
        expect(isPermissionError(null, "(#10) Missing permission instagram_manage_insights")).toBe(true);
        expect(isPermissionError(100, "The Media Insights API does not support the impressions metric")).toBe(false);
    });
});

describe("sumas", () => {
    it("suma embudos", () => {
        const total = sumFunnels([
            { ...EMPTY_FUNNEL, requests: 3, dmsSent: 2, openedBy: 1, clicks: 4, orders: 1, revenue: 1000 },
            { ...EMPTY_FUNNEL, requests: 1, dmsSent: 1, revenue: 0 },
        ]);
        expect(total).toEqual({ requests: 4, dmsSent: 3, openedBy: 1, clicks: 4, orders: 1, revenue: 1000 });
    });

    it("una métrica que ningún post tiene queda vacía, no en cero", () => {
        expect(sumInsight([EMPTY_INSIGHTS, EMPTY_INSIGHTS], "reach")).toBeNull();
        expect(sumInsight([{ ...EMPTY_INSIGHTS, reach: 5 }, EMPTY_INSIGHTS], "reach")).toBe(5);
    });
});
