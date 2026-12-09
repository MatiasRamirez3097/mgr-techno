// Formulario de etiqueta de Andreani en el detalle de la orden

export interface AndreaniLabelAddress {
    postcode: string;
    street: string;
    number: string;
    city: string;
    region: string;
    // Piso, depto, observaciones
    extra: string;
}

export interface AndreaniLabelRecipient {
    fullName: string;
    email: string;
    documentType: string;
    documentNumber: string;
    phone: string;
}

/** Lo que el admin revisa y confirma antes de generar. */
export interface AndreaniLabelInput {
    package: { kilos: number; largo: number; ancho: number; alto: number };
    declaredValue: number;
    destinationType: "home" | "branch";
    branchId: string;
    address: AndreaniLabelAddress;
    recipient: AndreaniLabelRecipient;
}

/** Propuesta precargada a partir del pedido. */
export interface AndreaniLabelDraft extends AndreaniLabelInput {
    // Unidades sin peso o sin medidas: el bulto sugerido se queda corto
    incompleteUnits: number;
    // Configuración que falta (remitente, origen, credenciales): no se puede generar
    missingConfig: string[];
}
