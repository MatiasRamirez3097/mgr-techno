import { describe, expect, it } from "vitest";
import { isPaymentAllowedForShipping } from "@/lib/checkout/paymentRules";

describe("isPaymentAllowedForShipping", () => {
    it("efectivo sólo con retiro o cadetería", () => {
        expect(isPaymentAllowedForShipping("cash", "local_pickup")).toBe(true);
        expect(isPaymentAllowedForShipping("cash", "local_shipping")).toBe(true);
        for (const method of ["andreani", "andreani_branch", "viacargo"]) {
            expect(isPaymentAllowedForShipping("cash", method)).toBe(false);
        }
    });

    it("transferencia y tarjeta con cualquier envío", () => {
        for (const method of ["local_pickup", "local_shipping", "andreani", "andreani_branch", "viacargo"]) {
            expect(isPaymentAllowedForShipping("bank_transfer", method)).toBe(true);
            expect(isPaymentAllowedForShipping("mercadopago", method)).toBe(true);
        }
    });
});
