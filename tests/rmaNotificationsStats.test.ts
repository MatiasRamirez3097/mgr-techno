import { describe, expect, it } from "vitest";
import { buildRmaEmail, rmaStatusNotifies } from "@/lib/rma/rmaEmail";
import { buildRateRows, countBy, median, parseStatsMonths } from "@/lib/rma/rmaStats";

const base = {
    number: "RMA-0007",
    customerName: "Juan Pérez",
    productName: "Mouse X",
    serialNumber: "ABC123",
};

describe("emails de garantía", () => {
    it("avisa sólo en los estados que le importan al cliente", () => {
        expect(rmaStatusNotifies("open")).toBe(true);
        expect(rmaStatusNotifies("resolved")).toBe(true);
        expect(rmaStatusNotifies("diagnosing")).toBe(false);
        expect(rmaStatusNotifies("closed")).toBe(false);
        expect(buildRmaEmail({ ...base, status: "diagnosing" })).toBeNull();
    });

    it("usa el nombre de pila, el número de caso y el estado público", () => {
        const email = buildRmaEmail({ ...base, status: "open" })!;
        expect(email.subject).toBe("Garantía RMA-0007: Aceptado: esperamos el equipo");
        expect(email.paragraphs[0]).toMatch(/^Hola Juan,/);
        expect(email.paragraphs.join(" ")).toContain("RMA-0007");
    });

    it("incluye la resolución y la nota pública", () => {
        const email = buildRmaEmail({ ...base, status: "resolved", resolution: "replaced", publicNote: "  Pasá el lunes  " })!;
        expect(email.paragraphs[0]).toContain("reemplazo");
        expect(email.paragraphs.at(-1)).toBe("Pasá el lunes");
    });
});

describe("estadísticas de garantías", () => {
    it("mediana", () => {
        expect(median([])).toBeNull();
        expect(median([5, 1, 3])).toBe(3);
        expect(median([4, 1, 3, 2])).toBe(2.5);
    });

    it("período válido o 12 meses", () => {
        expect(parseStatsMonths("6")).toBe(6);
        expect(parseStatsMonths("7")).toBe(12);
        expect(parseStatsMonths(undefined)).toBe(12);
    });

    it("tasa de falla por grupo, ordenada por casos y sin base = sin tasa", () => {
        const cases = countBy(["a", "a", "b", "c", null, "a"], (x) => x);
        const rows = buildRateRows(cases, new Map([["a", 30], ["b", 4]]), new Map([["a", "A"], ["b", "B"]]));
        expect(rows.map((r) => r.key)).toEqual(["a", "b", "c"]);
        expect(rows[0]).toMatchObject({ name: "A", cases: 3, base: 30, rate: 0.1 });
        expect(rows[1].rate).toBe(0.25);
        expect(rows[2]).toMatchObject({ name: "Sin dato", base: 0, rate: null });
    });
});
