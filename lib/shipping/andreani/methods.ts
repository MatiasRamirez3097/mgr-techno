// Métodos de envío que despacha Andreani (a domicilio y a sucursal)
export const ANDREANI_SHIPPING_METHODS = ["andreani", "andreani_branch"] as const;

export const isAndreaniShippingMethod = (method?: string | null) =>
    ANDREANI_SHIPPING_METHODS.includes(method as (typeof ANDREANI_SHIPPING_METHODS)[number]);
