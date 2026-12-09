import { describe, expect, it } from "vitest";
import { packageVolumeCm3, suggestAndreaniPackage } from "@/lib/shipping/andreani/package";
import {
    buildAndreaniShipmentBody,
    missingShipmentData,
    splitStreetAddress,
    type AndreaniShipmentInput,
} from "@/lib/shipping/andreani/shipmentOrder";
import { isAndreaniUrl, parseShipmentResponse } from "@/lib/shipping/andreani/client";

describe("suggestAndreaniPackage", () => {
    it("suma pesos y apila los productos sobre su cara más grande", () => {
        const pkg = suggestAndreaniPackage([
            // Placa de video: 30×12×5, se acuesta igual aunque venga cargada en otro orden
            { weight: 1.2, length: 5, width: 30, height: 12, quantity: 1 },
            // Dos memorias 14×4×1
            { weight: 0.05, length: 14, width: 4, height: 1, quantity: 2 },
        ]);
        expect(pkg).toEqual({ kilos: 1.3, largo: 30, ancho: 12, alto: 7, incompleteUnits: 0 });
        expect(packageVolumeCm3(pkg)).toBe(30 * 12 * 7);
    });

    it("cuenta las unidades sin peso o medidas y usa una caja chica si no hay datos", () => {
        expect(suggestAndreaniPackage([{ quantity: 3 }])).toEqual({
            kilos: 1,
            largo: 30,
            ancho: 20,
            alto: 10,
            incompleteUnits: 3,
        });
        expect(
            suggestAndreaniPackage([
                { weight: 2, length: 40, width: 30, height: 10, quantity: 1 },
                { weight: 0, length: 10, width: 10, height: 10, quantity: 1 },
            ]).incompleteUnits,
        ).toBe(1);
    });
});

describe("splitStreetAddress", () => {
    it("separa calle, número y resto", () => {
        expect(splitStreetAddress("Caaguazú 3971")).toEqual({ street: "Caaguazú", number: "3971", extra: "" });
        expect(splitStreetAddress("Av. Pellegrini 1520, piso 3 B")).toEqual({
            street: "Av. Pellegrini",
            number: "1520",
            extra: "piso 3 B",
        });
        expect(splitStreetAddress("Calle 9 de Julio N° 250")).toEqual({
            street: "Calle 9 de Julio",
            number: "250",
            extra: "",
        });
    });

    it("sin número reconocible deja todo en la calle", () => {
        expect(splitStreetAddress("Caaguazú 3971 piso 2")).toEqual({
            street: "Caaguazú",
            number: "3971",
            extra: "piso 2",
        });
        expect(splitStreetAddress("25 de Mayo 800 dpto 4")).toEqual({
            street: "25 de Mayo",
            number: "800",
            extra: "dpto 4",
        });
        expect(splitStreetAddress("Ruta 34 km 5")).toEqual({ street: "Ruta 34 km", number: "5", extra: "" });
        expect(splitStreetAddress("Sin numeración")).toEqual({ street: "Sin numeración", number: "", extra: "" });
        expect(splitStreetAddress(undefined)).toEqual({ street: "", number: "", extra: "" });
    });
});

const INPUT: AndreaniShipmentInput = {
    contract: "400000001",
    package: { kilos: 0.4, largo: 10, ancho: 10, alto: 5 },
    declaredValue: 10000.4,
    recipient: {
        fullName: "Cliente Prueba",
        email: "cliente@example.com",
        documentType: "DNI",
        documentNumber: "11.111.111",
        phone: "(341) 111-1111",
    },
    destination: {
        type: "home",
        address: { postcode: "2000", street: "Córdoba", number: "1000", city: "Rosario", region: "Santa Fe", extra: "2B" },
    },
    sender: {
        fullName: "Tienda",
        email: "tienda@example.com",
        documentType: "CUIT",
        documentNumber: "20-11111111-1",
        phone: "341 222 2222",
    },
    origin: { postcode: "2005", street: "Origen", number: "100", city: "ROSARIO", extra: "Entre A y B" },
};

describe("buildAndreaniShipmentBody", () => {
    it("arma el body con el formato de la API", () => {
        const body = buildAndreaniShipmentBody(INPUT);
        expect(body.contrato).toBe("400000001");
        expect(body.bultos).toEqual([{ kilos: 0.4, volumenCM: 500, valorDeclaradoConImpuestos: 10000 }]);
        expect(body.destinatario).toEqual([
            {
                nombreCompleto: "Cliente Prueba",
                email: "cliente@example.com",
                documentoTipo: "DNI",
                documentoNumero: "11111111",
                telefonos: [{ tipo: 2, numero: "3411111111" }],
            },
        ]);
        expect(body.destino).toEqual({
            postal: {
                codigoPostal: "2000",
                calle: "Córdoba",
                numero: "1000",
                localidad: "Rosario",
                region: "Santa Fe",
                pais: "Argentina",
                componentesDeDireccion: [{ meta: "observaciones", contenido: "2B" }],
            },
        });
        expect(body.origen.postal.componentesDeDireccion).toEqual([{ meta: "entreCalle", contenido: "Entre A y B" }]);
        expect(body.remitente.documentoNumero).toBe("20111111111");
    });

    it("a sucursal manda sólo el id", () => {
        const body = buildAndreaniShipmentBody({ ...INPUT, destination: { type: "branch", branchId: " 10048 " } });
        expect(body.destino).toEqual({ sucursal: { id: "10048" } });
    });
});

describe("missingShipmentData", () => {
    it("lista lo que falta", () => {
        expect(missingShipmentData(INPUT)).toEqual([]);
        const missing = missingShipmentData({
            ...INPUT,
            recipient: { ...INPUT.recipient, phone: "" },
            destination: { type: "branch", branchId: "" },
            package: { ...INPUT.package, kilos: 0 },
        });
        expect(missing).toEqual(["teléfono del destinatario", "sucursal de destino", "peso y medidas del bulto"]);
    });
});

describe("parseShipmentResponse", () => {
    it("toma el número de envío y el link de la etiqueta del bulto", () => {
        expect(
            parseShipmentResponse({
                estado: "Pendiente",
                bultos: [
                    {
                        numeroDeEnvio: "360000123456789",
                        linking: [
                            {
                                meta: "Etiqueta",
                                contenido: "https://apis.andreani.com/v2/ordenes-de-envio/360000123456789/etiquetas?bulto=1",
                            },
                        ],
                    },
                ],
            }),
        ).toEqual({
            shipmentNumber: "360000123456789",
            labelUrl: "https://apis.andreani.com/v2/ordenes-de-envio/360000123456789/etiquetas?bulto=1",
            status: "Pendiente",
        });
    });

    it("sin link (o con un link ajeno) usa el endpoint estándar; sin número devuelve null", () => {
        expect(
            parseShipmentResponse({
                bultos: [{ numeroDeEnvio: "36001", linking: [{ meta: "Etiqueta", contenido: "https://otro.com/x" }] }],
            })?.labelUrl,
        ).toBe("https://apis.andreani.com/v2/ordenes-de-envio/36001/etiquetas");
        expect(parseShipmentResponse({ bultos: [] })).toBeNull();
        expect(parseShipmentResponse(null)).toBeNull();
    });
});

describe("isAndreaniUrl", () => {
    it("sólo acepta la API de Andreani por https", () => {
        expect(isAndreaniUrl("https://apis.andreani.com/v2/x")).toBe(true);
        expect(isAndreaniUrl("http://apis.andreani.com/v2/x")).toBe(false);
        expect(isAndreaniUrl("https://apis.andreani.com.evil.com/x")).toBe(false);
        expect(isAndreaniUrl("no es url")).toBe(false);
    });
});

describe("andreaniManualLabelSchema", () => {
    it("el número de envío es opcional y se recorta", async () => {
        const { andreaniManualLabelSchema } = await import("@/lib/validators/andreaniLabelSchema");
        expect(andreaniManualLabelSchema.parse({})).toEqual({ shipmentNumber: "" });
        expect(andreaniManualLabelSchema.parse({ shipmentNumber: " 360002412345678 " })).toEqual({
            shipmentNumber: "360002412345678",
        });
        expect(andreaniManualLabelSchema.safeParse({ shipmentNumber: "36000 <script>" }).success).toBe(false);
    });
});
