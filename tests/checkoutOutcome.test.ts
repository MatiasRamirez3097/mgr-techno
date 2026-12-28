import { describe, expect, it } from "vitest";
import { getCheckoutOutcome } from "@/lib/checkout/checkoutOutcome";

const card = (status?: string | string[], paymentStatus = "pending") =>
    getCheckoutOutcome({ method: "mercadopago", status, paymentStatus });

describe("getCheckoutOutcome", () => {
    it("efectivo y transferencia no dependen de Mercado Pago", () => {
        expect(getCheckoutOutcome({ method: "cash" })).toBe("cash");
        expect(getCheckoutOutcome({ method: "bank_transfer" })).toBe("bank_transfer");
    });

    it("tarjeta: según el estado que devuelve Mercado Pago", () => {
        expect(card("approved")).toBe("approved");
        expect(card("pending")).toBe("pending");
        expect(card("in_process")).toBe("pending");
        expect(card("rejected")).toBe("failed");
        expect(card("null")).toBe("failed");
    });

    it("sin estado no da la compra por confirmada", () => {
        expect(card(undefined)).toBe("pending");
    });

    it("con el estado repetido usa el último, que es el de Mercado Pago", () => {
        expect(card(["pending", "approved"])).toBe("approved");
        expect(card(["rejected", "null"])).toBe("failed");
    });

    it("si el pedido ya figura pagado, está aprobado", () => {
        expect(card("pending", "paid")).toBe("approved");
    });
});
