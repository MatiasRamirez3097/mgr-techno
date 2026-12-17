import { describe, expect, it } from "vitest";
import {
    applyDefaultCosts,
    getInternalProductIds,
    marginOnCost,
    pickDefaultCostOption,
    quoteLineMargin,
    type QuoteCostOption,
} from "@/lib/quotes/costOptions";
import type { QuoteItemDTO } from "@/types/shared/quote";

const stock: QuoteCostOption = { source: "stock", cost: 900, inStock: true, stockLabel: "2 u." };
const elit: QuoteCostOption = { source: "elit", cost: 1000, inStock: true, stockLabel: "5" };
const invid: QuoteCostOption = { source: "invid", cost: 950, inStock: false, stockLabel: null };
const newbytes: QuoteCostOption = { source: "newbytes", cost: 980, inStock: true, stockLabel: "1" };

const internal = (over: Partial<QuoteItemDTO> = {}): QuoteItemDTO => ({
    origin: "internal",
    productId: "p1",
    name: "Producto",
    quantity: 1,
    unitPrice: 1300,
    taxRate: 10.5,
    subtotal: 1300,
    ...over,
});

describe("pickDefaultCostOption", () => {
    it("prefiere el stock propio", () => {
        expect(pickDefaultCostOption([elit, stock])?.source).toBe("stock");
    });

    it("sin stock propio, el distribuidor más barato con stock", () => {
        expect(pickDefaultCostOption([elit, invid, newbytes])?.source).toBe("newbytes");
    });

    it("sin nada con stock no elige", () => {
        expect(pickDefaultCostOption([invid])).toBeNull();
        expect(pickDefaultCostOption([])).toBeNull();
    });
});

describe("margen", () => {
    it("se calcula sobre el costo", () => {
        expect(marginOnCost(1300, 1000)).toBeCloseTo(0.3);
        expect(marginOnCost(1300, 0)).toBeNull();
    });

    it("la línea descuenta el descuento y multiplica por cantidad", () => {
        expect(quoteLineMargin({ unitPrice: 1300, quantity: 2, discount: 200, costPrice: 1000 })).toBeCloseTo(
            0.2,
        );
    });

    it("pasa a pesos los presupuestos en dólares", () => {
        expect(quoteLineMargin({ unitPrice: 1.3, quantity: 1, costPrice: 1000, exchangeRate: 1000 })).toBeCloseTo(
            0.3,
        );
    });
});

describe("applyDefaultCosts", () => {
    const options = { p1: [stock, elit], p2: [invid, elit] };

    it("completa productos propios sin costo, también en PC Armada", () => {
        const items: QuoteItemDTO[] = [
            internal(),
            internal({
                isCustomPc: true,
                productId: undefined,
                components: [{ origin: "internal", productId: "p2", name: "C", quantity: 1, unitPrice: 0 }],
            }),
        ];
        const result = applyDefaultCosts(items, options);
        expect(result[0]).toMatchObject({ costPrice: 900, costSource: "stock" });
        expect(result[1].components?.[0]).toMatchObject({ costPrice: 1000, costSource: "elit" });
    });

    it("respeta el origen elegido, el costo cargado y los otros orígenes", () => {
        const items: QuoteItemDTO[] = [
            internal({ costSource: "manual", costPrice: 0 }),
            internal({ costPrice: 700 }),
            internal({ origin: "distributor", distributor: "elit", costPrice: 1000 }),
            internal({ productId: "sin-opciones" }),
        ];
        expect(applyDefaultCosts(items, options)).toBe(items);
    });
});

describe("getInternalProductIds", () => {
    it("junta líneas y componentes sin repetir", () => {
        const items: QuoteItemDTO[] = [
            internal({ productId: "b" }),
            internal({
                isCustomPc: true,
                components: [
                    { origin: "internal", productId: "a", name: "C", quantity: 1, unitPrice: 0 },
                    { origin: "manual", name: "M", quantity: 1, unitPrice: 0 },
                ],
            }),
        ];
        expect(getInternalProductIds(items)).toEqual(["a", "b"]);
    });
});
