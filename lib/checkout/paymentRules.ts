// El efectivo se cobra en mano: sólo con retiro en el local o cadetería propia
const CASH_SHIPPING_METHODS = ["local_pickup", "local_shipping"];

export const CASH_SHIPPING_MESSAGE =
    "El pago en efectivo sólo está disponible con retiro en el local o cadetería en Rosario.";

/** Si una forma de pago se puede usar con el envío elegido. La usan el checkout y la API. */
export function isPaymentAllowedForShipping(
    paymentMethod: string,
    shippingMethod: string,
): boolean {
    return (
        paymentMethod !== "cash" ||
        CASH_SHIPPING_METHODS.includes(shippingMethod)
    );
}
