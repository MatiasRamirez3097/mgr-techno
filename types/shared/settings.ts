export interface StoreSettingsDTO {
    mercadoPagoSurchargePercent: number;
}

// Envíos: plantillas de link de seguimiento con {codigo} (sólo admin)
export interface ShippingSettingsDTO {
    andreaniTrackingUrl: string;
    viacargoTrackingUrl: string;
    // Etiquetas de Andreani
    andreaniSender: {
        fullName: string;
        email: string;
        documentType: string;
        documentNumber: string;
        phone: string;
    };
    andreaniOrigin: {
        postcode: string;
        street: string;
        number: string;
        city: string;
        region: string;
        // Entre calles
        extra: string;
    };
}

// Configuración de distribuidores (sólo admin)
export interface ProductDataReviewSettingsDTO {
    // Lo que propone la tarea de revisión de datos espera aprobación antes de aplicarse
    productDataReviewRequiresApproval: boolean;
}

export interface WarrantySettingsDTO {
    // Meses de garantía al cliente para los productos que no definen la suya
    defaultWarrantyMonths: number;
}

export interface AnalyticsSettingsDTO {
    // Resumen diario de visitas (el de ayer) en Discord
    analyticsDigestEnabled: boolean;
}

export interface DistributorSettingsDTO {
    // Sumar al precio de PCMODD el IVA de la columna C de su hoja
    pcmoddApplyIva: boolean;
}

// Configuración de la revisión de precios (sólo admin)
export interface PricingSettingsDTO {
    targetMarginPercent: number;
    minMarginPercent: number;
    priceRoundingStep: number;
    // Costo de Mercado Pago (%) en ventas con la promo de 3 cuotas sin interés
    installmentPromoFeePercent: number;
}

/** Modo mantenimiento de la tienda (se edita en /admin/settings). */
export interface MaintenanceSettingsDTO {
    enabled: boolean;
    title: string;
    message: string;
    // YYYY-MM-DD; vacío = sin fecha
    returnDate: string;
    contactText: string;
    showWhatsapp: boolean;
}
