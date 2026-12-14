import { describe, expect, it } from "vitest";
import { computeSupplierWarranty, resolveSupplierWarrantyMonths } from "@/lib/inventory/warranty";
import { canTransition, getNextRmaStatuses } from "@/lib/rma/rma";
import { parseWarrantyMonths } from "@/lib/suppliers/supplierWarranty";

describe("garantía del proveedor", () => {
    const received = new Date("2026-01-31T12:00:00Z");

    it("cuenta los meses desde la recepción de la compra", () => {
        const w = computeSupplierWarranty(received, 6, new Date("2026-06-01T00:00:00Z"));
        expect(w.active).toBe(true);
        expect(w.expiresAt.toISOString().slice(0, 10)).toBe("2026-07-31");
        expect(computeSupplierWarranty(received, 6, new Date("2026-08-01T00:00:00Z")).active).toBe(false);
    });

    it("el ítem de la compra pisa al proveedor, sólo para su producto", () => {
        const items = [
            { productId: "a", warrantyMonths: 24 },
            { productId: "b", warrantyMonths: null },
        ];
        expect(resolveSupplierWarrantyMonths(items, "a", 12)).toEqual({ months: 24, source: "item" });
        expect(resolveSupplierWarrantyMonths(items, "b", 12)).toEqual({ months: 12, source: "supplier" });
        expect(resolveSupplierWarrantyMonths(items, "b", null)).toBeNull();
        expect(resolveSupplierWarrantyMonths(undefined, "a", 6)).toEqual({ months: 6, source: "supplier" });
    });

    it("parsea los meses del formulario", () => {
        expect(parseWarrantyMonths("")).toBeNull();
        expect(parseWarrantyMonths(null)).toBeNull();
        expect(parseWarrantyMonths("12")).toBe(12);
        expect(parseWarrantyMonths(0)).toBe(0);
        expect(parseWarrantyMonths(-1)).toBeNull();
        expect(parseWarrantyMonths("abc")).toBeNull();
    });

    it("al proveedor y de vuelta sólo por el envío/devolución, no por cambio de estado manual", () => {
        expect(canTransition("received", "with_supplier")).toBe(false);
        expect(getNextRmaStatuses("with_supplier")).toEqual([]);
    });
});
