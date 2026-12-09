/**
 * Armado del body de POST /v2/ordenes-de-envio de Andreani (alta del envío y su etiqueta).
 * Funciones puras: la llamada HTTP está en ./client.ts.
 */
import { packageVolumeCm3, type AndreaniPackage } from "./package";

export interface AndreaniPerson {
    fullName: string;
    email: string;
    documentType: string;
    documentNumber: string;
    phone: string;
}

export interface AndreaniPostalAddress {
    postcode: string;
    street: string;
    number: string;
    city: string;
    region?: string;
    // Piso, depto o entre calles: va como componente de la dirección
    extra?: string;
}

// Origen y remitente: configuración de la tienda (/admin/settings → Envíos)
export interface AndreaniSenderConfig {
    sender: AndreaniPerson;
    origin: AndreaniPostalAddress;
}

export type AndreaniDestination =
    | { type: "home"; address: AndreaniPostalAddress }
    | { type: "branch"; branchId: string };

export interface AndreaniShipmentInput extends AndreaniSenderConfig {
    contract: string;
    package: AndreaniPackage;
    declaredValue: number;
    recipient: AndreaniPerson;
    destination: AndreaniDestination;
}

// Tipo de teléfono de Andreani: 2 = celular
const PHONE_TYPE_MOBILE = 2;

const digits = (value: string) => value.replace(/\D/g, "");

/**
 * "Caaguazú 3971 piso 2" → calle "Caaguazú", número "3971", resto "piso 2".
 * Es una propuesta para precargar el formulario; sin número reconocible queda todo en la calle.
 */
export function splitStreetAddress(address: string | null | undefined): {
    street: string;
    number: string;
    extra: string;
} {
    const clean = (address || "").replace(/\s+/g, " ").trim();
    // La altura es el primer número seguido de fin, coma o algo como "piso": así en
    // "9 de Julio 250" toma 250 y no el 9 del nombre de la calle
    const match = clean.match(
        /^(.+?)\s+(?:N[°º.]?\s*)?(\d+[A-Za-z]?)\s*(?:,\s*|\s+(?=(?:piso|p\.|dto|dpto|depto|departamento|torre|block|casa|lote|of|oficina|pb|local)(?:\s|\d|$))|$)(.*)$/i,
    );
    if (!match || !match[1].trim()) return { street: clean, number: "", extra: "" };
    return {
        street: match[1].replace(/[,\s]+$/, "").trim(),
        number: match[2],
        extra: match[3].trim(),
    };
}

function person(p: AndreaniPerson) {
    return {
        nombreCompleto: p.fullName.trim(),
        email: p.email.trim(),
        documentoTipo: p.documentType.trim() || "DNI",
        documentoNumero: digits(p.documentNumber),
        telefonos: [{ tipo: PHONE_TYPE_MOBILE, numero: digits(p.phone) }],
    };
}

function postal(a: AndreaniPostalAddress, extraMeta: string) {
    return {
        codigoPostal: a.postcode.trim(),
        calle: a.street.trim(),
        numero: a.number.trim(),
        localidad: a.city.trim(),
        ...(a.region?.trim() ? { region: a.region.trim() } : {}),
        pais: "Argentina",
        ...(a.extra?.trim() ? { componentesDeDireccion: [{ meta: extraMeta, contenido: a.extra.trim() }] } : {}),
    };
}

export function buildAndreaniShipmentBody(input: AndreaniShipmentInput) {
    return {
        contrato: input.contract,
        bultos: [
            {
                kilos: input.package.kilos,
                // Andreani recibe el volumen; las medidas quedan guardadas en el pedido
                volumenCM: packageVolumeCm3(input.package),
                valorDeclaradoConImpuestos: Math.round(input.declaredValue),
            },
        ],
        destinatario: [person(input.recipient)],
        destino:
            input.destination.type === "branch"
                ? { sucursal: { id: input.destination.branchId.trim() } }
                : { postal: postal(input.destination.address, "observaciones") },
        origen: { postal: postal(input.origin, "entreCalle") },
        remitente: person(input.sender),
    };
}

/** Datos que faltan para poder generar (mensajes para el admin). */
export function missingShipmentData(input: AndreaniShipmentInput): string[] {
    const missing: string[] = [];
    const check = (value: string | undefined, label: string) => {
        if (!value?.trim()) missing.push(label);
    };
    check(input.contract, "número de contrato (ANDREANI_CONTRATO)");
    check(input.sender.fullName, "nombre del remitente");
    check(input.sender.documentNumber, "documento del remitente");
    check(input.sender.phone, "teléfono del remitente");
    check(input.sender.email, "email del remitente");
    check(input.origin.postcode, "código postal de origen");
    check(input.origin.street, "calle de origen");
    check(input.origin.number, "número de origen");
    check(input.origin.city, "localidad de origen");
    check(input.recipient.fullName, "nombre del destinatario");
    check(input.recipient.documentNumber, "documento del destinatario");
    check(input.recipient.phone, "teléfono del destinatario");
    if (input.destination.type === "branch") {
        check(input.destination.branchId, "sucursal de destino");
    } else {
        check(input.destination.address.postcode, "código postal de destino");
        check(input.destination.address.street, "calle de destino");
        check(input.destination.address.number, "número de destino");
        check(input.destination.address.city, "localidad de destino");
    }
    const { kilos, largo, ancho, alto } = input.package;
    if (!(kilos > 0) || !(largo > 0) || !(ancho > 0) || !(alto > 0)) missing.push("peso y medidas del bulto");
    return missing;
}
