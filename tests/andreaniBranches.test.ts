import { describe, expect, it } from "vitest";
import { parseAndreaniBranches } from "@/lib/shipping/andreani/branches";
import { isAndreaniShippingMethod } from "@/lib/shipping/andreani/methods";
import { buildTrackingUrl } from "@/lib/shipping/tracking";
import { createOrderSchema } from "@/lib/validators/createOrderSchema";

describe("parseAndreaniBranches", () => {
    it("normaliza id, nombre, dirección y horario", () => {
        expect(
            parseAndreaniBranches([
                {
                    id: 10048,
                    canal: "B2C",
                    descripcion: "Corrientes Centro",
                    direccion: { calle: "Junín", numero: 1234, localidad: "Corrientes", codigoPostal: "3400" },
                    horarioDeAtencion: "Lun a Vie 9 a 18",
                },
            ]),
        ).toEqual([
            {
                id: "10048",
                name: "Corrientes Centro",
                address: "Junín 1234, Corrientes (3400)",
                hours: "Lun a Vie 9 a 18",
            },
        ]);
    });

    it("acepta la lista envuelta, descarta sin id o repetidas", () => {
        const branches = parseAndreaniBranches({
            content: [
                { codigo: "A1", canal: "B2C", nombre: "Uno", direccion: "Calle 1" },
                { codigo: "A1", canal: "B2C", nombre: "Repetida" },
                { canal: "B2C", descripcion: "Sin id" },
                { id: "C3", canal: "dms" },
            ],
        });
        expect(branches).toEqual([
            { id: "A1", name: "Uno", address: "Calle 1" },
            { id: "C3", name: "Sucursal C3", address: "" },
        ]);
        expect(parseAndreaniBranches(null)).toEqual([]);
        expect(parseAndreaniBranches("error")).toEqual([]);
    });

    it("sólo deja retirar en sucursales de canal B2C o DMS", () => {
        // Forma real de GET /v2/sucursales?codigoPostal=2000
        const branches = parseAndreaniBranches([
            { id: 10044, canal: "B2C", datosAdicionales: { entregaEnvios: true } },
            { id: 20004, canal: "B2B", datosAdicionales: { entregaEnvios: false } },
            { id: 30009, canal: "DMS", datosAdicionales: { entregaEnvios: false } },
            { id: 40434, canal: "CDS", datosAdicionales: { entregaEnvios: true } },
            { id: 50000 },
        ]);
        expect(branches.map((b) => b.id)).toEqual(["10044", "30009"]);
    });
});

describe("andreani_branch", () => {
    it("es un envío de Andreani con seguimiento en la web de Andreani", () => {
        expect(isAndreaniShippingMethod("andreani_branch")).toBe(true);
        expect(isAndreaniShippingMethod("viacargo")).toBe(false);
        expect(
            buildTrackingUrl("andreani_branch", "3600", {
                andreaniTrackingUrl: "https://a.test/{codigo}",
                viacargoTrackingUrl: "https://v.test/{codigo}",
            }),
        ).toBe("https://a.test/3600");
    });

    it("el checkout exige la sucursal", () => {
        const shipping = createOrderSchema.shape.shippingMethod;
        expect(shipping.safeParse({ method: "andreani_branch", title: "x", cost: 100 }).success).toBe(false);
        expect(
            shipping.safeParse({ method: "andreani_branch", title: "x", cost: 100, andreaniBranch: { id: "10048" } })
                .success,
        ).toBe(true);
        expect(shipping.safeParse({ method: "andreani", title: "x", cost: 100 }).success).toBe(true);
    });
});
