import { describe, expect, it } from "vitest";
import { quoteDocumentTemplate } from "@/lib/pdf/templates/quoteDocumentTemplate";
import type { QuoteDTO } from "@/types/shared/quote";

const render = (item: Record<string, unknown>) =>
    quoteDocumentTemplate({
        number: "PRE-0001-00000001",
        date: "2026-12-18T12:00:00.000Z",
        expirationDate: "2026-12-25T12:00:00.000Z",
        currency: "ARS",
        subtotal: 100,
        ivaTotal: 0,
        discountTotal: 0,
        total: 100,
        items: [{ name: "Placa de video", quantity: 1, unitPrice: 100, subtotal: 100, ...item }],
    } as unknown as QuoteDTO);

describe("quoteDocumentTemplate", () => {
    it("no muestra el distribuidor ni su código", () => {
        const html = render({ origin: "distributor", distributor: "invid", distributorSku: "INT-999", sku: "INT-999" });
        expect(html).toContain("Placa de video");
        expect(html).not.toMatch(/invid/i);
        expect(html).not.toContain("INT-999");
    });

    it("no usa el código del distribuidor cuando falta el sku", () => {
        const html = render({ origin: "distributor", distributor: "air", distributorSku: "INT-999", sku: "" });
        expect(html).not.toContain("INT-999");
    });

    it("muestra el sku si no es el código del distribuidor", () => {
        const html = render({ origin: "distributor", distributor: "air", distributorSku: "INT-999", sku: "MPN-123" });
        expect(html).toContain("MPN-123");
        expect(html).not.toContain("INT-999");
    });

    it("mantiene el sku de los productos propios", () => {
        expect(render({ origin: "internal", sku: "MGR-1" })).toContain("MGR-1");
    });
});
