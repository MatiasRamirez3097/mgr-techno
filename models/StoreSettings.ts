import { Schema, model, models } from "mongoose";
import { DOLLAR_AUTO_MODES } from "@/lib/dollarAdjustment";

// Documento único (_id = "store") con la configuración editable desde el panel
export const StoreSettingsSchema = new Schema(
    {
        _id: {
            type: String,
            default: "store",
        },
        // Recargo (%) sobre el precio final al pagar con Mercado Pago
        mercadoPagoSurchargePercent: {
            type: Number,
            default: 25,
            min: 0,
            max: 100,
        },
        // Revisión de precios (sólo admin; no se expone en getStoreSettings, que llega
        // al navegador en la tienda). Margen sobre el costo, en %; las categorías pueden
        // definir los suyos.
        targetMarginPercent: { type: Number, default: 20, min: 0, max: 1000 },
        minMarginPercent: { type: Number, default: 10, min: 0, max: 1000 },
        // Los precios sugeridos se redondean hacia arriba a un múltiplo de este valor
        priceRoundingStep: { type: Number, default: 100, min: 1 },
        // Lo que se lleva Mercado Pago (%, comisión + financiación de las cuotas que
        // absorbe la tienda) en una venta con la promo de 3 cuotas sin interés. Sólo
        // para calcular el margen real de esos productos en la revisión de precios.
        installmentPromoFeePercent: { type: Number, default: 20, min: 0, max: 100 },
        // Ajuste de precios por dólar (sólo admin): si participan todos los productos, salvo las
        // categorías y productos que digan otra cosa (dollarAdjust)
        dollarAdjustDefault: { type: Boolean, default: false },
        // Ajuste automático (lib/dollarAdjustment.ts): off | notify | apply, y sus límites en %
        dollarAutoMode: { type: String, enum: DOLLAR_AUTO_MODES, default: "off" },
        dollarAutoMinPercent: { type: Number, default: 3, min: 0.5, max: 50 },
        dollarAutoMaxPercent: { type: Number, default: 10, min: 1, max: 100 },
        // Distribuidores (sólo admin): si al precio de la hoja de PCMODD se le suma el IVA de su
        // columna C. Apagado, el costo es el precio tal cual.
        pcmoddApplyIva: { type: Boolean, default: true },
        // Stock a rotar (sólo admin): umbrales en días y % para marcar productos a empujar
        rotationSalesWindowDays: { type: Number, default: 90, min: 7, max: 730 },
        rotationSlowCoverageDays: { type: Number, default: 90, min: 1, max: 3650 },
        rotationOldStockDays: { type: Number, default: 120, min: 1, max: 3650 },
        rotationCheaperReplacementPercent: { type: Number, default: 3, min: 0, max: 100 },
        rotationCompetitorPercent: { type: Number, default: 5, min: 0, max: 100 },
        rotationRestockEnabled: { type: Boolean, default: false },
        rotationRestockCoverageDays: { type: Number, default: 7, min: 1, max: 365 },
        rotationNotifyEnabled: { type: Boolean, default: false },
        // Conteo rotativo de stock
        stockCountDailyProducts: { type: Number, default: 5, min: 1, max: 50 },
        stockCountRepeatDays: { type: Number, default: 30, min: 1, max: 365 },
        stockCountNotifyEnabled: { type: Boolean, default: true },
        // Envíos: link de seguimiento en la web de cada correo; {codigo} se reemplaza por el código
        andreaniTrackingUrl: { type: String, trim: true },
        viacargoTrackingUrl: { type: String, trim: true },
        // Etiquetas de Andreani: quién envía y desde dónde (sólo admin)
        andreaniSender: {
            fullName: { type: String, trim: true },
            email: { type: String, trim: true },
            documentType: { type: String, trim: true },
            documentNumber: { type: String, trim: true },
            phone: { type: String, trim: true },
        },
        andreaniOrigin: {
            postcode: { type: String, trim: true },
            street: { type: String, trim: true },
            number: { type: String, trim: true },
            city: { type: String, trim: true },
            region: { type: String, trim: true },
            extra: { type: String, trim: true },
        },
        // Visitas: resumen diario de ayer en Discord
        analyticsDigestEnabled: { type: Boolean, default: true },
        // Revisión de datos de productos (tarea en la nube de Claude): si lo que propone la tarea
        // espera aprobación en el panel. Apagado se aplica solo, salvo lo de confianza baja.
        productDataReviewRequiresApproval: { type: Boolean, default: true },
        // Garantía al cliente cuando el producto no define la suya (Product.warrantyMonths)
        defaultWarrantyMonths: { type: Number, default: 12, min: 0, max: 120 },
        // Modo mantenimiento: aviso en lugar de la tienda (lib/maintenance)
        maintenance: {
            enabled: { type: Boolean },
            title: { type: String, trim: true },
            message: { type: String, trim: true },
            returnDate: { type: String, trim: true },
            contactText: { type: String, trim: true },
            showWhatsapp: { type: Boolean },
        },
    },
    { timestamps: true },
);

export const StoreSettingsModel =
    models.StoreSettings || model("StoreSettings", StoreSettingsSchema);
