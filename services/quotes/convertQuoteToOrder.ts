import { connectDB } from "@/lib/mongodb";
import { QuoteModel } from "@/models/Quote";
import { CustomerModel } from "@/models/Customer";
import { formatMoney } from "@/lib/money/money";
import { assertQuoteRate, convertQuoteSchema } from "@/lib/validators/quoteCurrencySchema";
import { getUsdExchangeRate } from "@/services/exchangeRates/getUsdExchangeRate";
import { createAdminOrder } from "@/services/orders/createAdminOrder";

import {
    mapQuoteItemsToOrderItems,
    type QuoteItemForOrder,
} from "@/lib/quotes/mapQuoteItemsToOrderItems";

const NON_CONVERTIBLE_STATUSES = ["rejected", "expired"];

/**
 * Convierte un presupuesto en un pedido manual reutilizando createAdminOrder
 * (transacción, reserva de stock, totales e IVA). El pedido y la marca del
 * presupuesto como "converted" se guardan en la misma transacción.
 *
 * Un presupuesto en USD se pasa a pesos con la cotización indicada en `options` o, sin ella, con
 * la de hoy.
 */
export async function convertQuoteToOrder(quoteId: string, options: unknown = {}): Promise<{
    orderId: string;
    quoteNumber: string;
}> {
    const parsedOptions = convertQuoteSchema.safeParse(options);
    if (!parsedOptions.success) {
        throw new Error(parsedOptions.error.issues[0]?.message || "Cotización inválida");
    }

    await connectDB();

    const quote = await QuoteModel.findById(quoteId);
    if (!quote) {
        throw new Error("Presupuesto no encontrado");
    }

    if (quote.orderId) {
        return {
            orderId: quote.orderId.toString(),
            quoteNumber: quote.number,
        };
    }

    if (NON_CONVERTIBLE_STATUSES.includes(quote.status)) {
        throw new Error(
            "No se puede convertir un presupuesto rechazado o vencido",
        );
    }

    const items: QuoteItemForOrder[] = quote.items || [];

    if (items.length === 0) {
        throw new Error("El presupuesto no tiene ítems");
    }

    // Los precios del presupuesto ya incluyen IVA; en USD se pasan a pesos.
    // Lanza si hay ítems o componentes de PC Armada fuera del catálogo.
    let rate = 1;
    if (quote.currency === "USD") {
        rate = parsedOptions.data.exchangeRate ?? (await getUsdExchangeRate())?.rate ?? 0;
        assertQuoteRate({ currency: "USD", exchangeRate: rate });
    }
    const orderItems = mapQuoteItemsToOrderItems(items, rate);

    // Cliente: el del presupuesto o, si no tiene, el registrado con su email
    let customer = quote.customerId
        ? await CustomerModel.findById(quote.customerId)
        : null;

    if (!customer && quote.customer?.email) {
        customer = await CustomerModel.findOne({
            email: quote.customer.email.toLowerCase(),
        });
    }

    if (!customer) {
        throw new Error(
            "El presupuesto no tiene un cliente registrado. Asigná un cliente existente antes de convertirlo.",
        );
    }

    const quoteAddress = quote.customer?.address;
    const billing = customer.billing || {};
    const documentNumber =
        customer.document?.number || quote.customer?.documentNumber || "";

    if (!documentNumber) {
        throw new Error(
            "El cliente no tiene número de documento cargado (requerido en el pedido).",
        );
    }

    const order = await createAdminOrder(
        {
            source: "admin",
            customerId: customer._id.toString(),
            customerEmail: customer.email || quote.customer?.email || "",
            status: "pending",
            items: orderItems,
            payments: [],
            shippingMethod: { method: "local_pickup", cost: 0 },
            billing: {
                firstName: billing.firstName || customer.firstName || "",
                lastName: billing.lastName || customer.lastName || "",
                address:
                    billing.address ||
                    [quoteAddress?.street, quoteAddress?.number]
                        .filter(Boolean)
                        .join(" "),
                city: billing.city || quoteAddress?.city || "",
                state: billing.state || quoteAddress?.state || "",
                postcode: billing.postcode || quoteAddress?.zip || "",
                phone: billing.phone || customer.phone || "",
                country: billing.country || "AR",
                document: {
                    documentType:
                        customer.document?.documentType ||
                        quote.customer?.documentType ||
                        "DNI",
                    number: documentNumber,
                },
            },
            notes: [
                `Convertido desde Presupuesto Nº ${quote.number}.`,
                quote.currency === "USD" ? `Cotización del dólar: ${formatMoney(rate)}.` : "",
                quote.notes || "",
            ]
                .filter(Boolean)
                .join(" "),
        },
        {
            afterCreate: async (createdOrder, session) => {
                quote.status = "converted";
                quote.orderId = createdOrder._id;
                await quote.save({ session });
            },
        },
    );

    return {
        orderId: order._id.toString(),
        quoteNumber: quote.number,
    };
}
