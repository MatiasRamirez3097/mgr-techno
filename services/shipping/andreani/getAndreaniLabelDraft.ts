import { connectDB } from "@/lib/mongodb";
import { ProductModel } from "@/models";
import { suggestAndreaniPackage, type PackageUnit } from "@/lib/shipping/andreani/package";
import { splitStreetAddress } from "@/lib/shipping/andreani/shipmentOrder";
import { getShippingSettings } from "@/services/settings/getShippingSettings";
import { getAndreaniContract } from "@/lib/andreani";
import type { OrderDTO } from "@/types/shared/order";
import type { AndreaniLabelDraft } from "@/types/shared/andreaniLabel";
import type { ShippingSettingsDTO } from "@/types/shared/settings";

type ProductDims = {
    _id: unknown;
    weight?: number;
    dimensions?: { length?: number; width?: number; height?: number };
};

const hasOwnData = (p?: ProductDims) => Boolean(p && (p.weight ?? 0) > 0 && (p.dimensions?.height ?? 0) > 0);

const toUnit = (p: ProductDims | undefined, quantity: number): PackageUnit => ({
    weight: p?.weight,
    length: p?.dimensions?.length,
    width: p?.dimensions?.width,
    height: p?.dimensions?.height,
    quantity,
});

/** Unidades físicas del pedido: un combo sin peso/medidas propios cuenta como sus componentes. */
async function getPackageUnits(order: OrderDTO): Promise<PackageUnit[]> {
    const ids = new Set<string>();
    for (const item of order.items) {
        ids.add(item.productId);
        for (const c of item.bundleComponents || []) ids.add(c.productId);
    }
    const products = await ProductModel.find({ _id: { $in: [...ids] } }, { weight: 1, dimensions: 1 }).lean<
        ProductDims[]
    >();
    const byId = new Map(products.map((p) => [String(p._id), p]));

    return order.items.flatMap((item) => {
        const product = byId.get(item.productId);
        const components = item.isBundle ? item.bundleComponents || [] : [];
        if (components.length > 0 && !hasOwnData(product)) {
            return components.map((c) =>
                toUnit(byId.get(c.productId), c.totalQuantity || item.quantity * Math.max(1, c.quantityPerBundle)),
            );
        }
        return [toUnit(product, item.quantity)];
    });
}

/** Configuración que falta para poder generar etiquetas (mensajes para el admin). */
export function getMissingAndreaniConfig(settings: ShippingSettingsDTO, destinationType: "home" | "branch"): string[] {
    const missing: string[] = [];
    if (!process.env.ANDREANI_USUARIO || !process.env.ANDREANI_PASSWORD) {
        missing.push("credenciales de Andreani (ANDREANI_USUARIO / ANDREANI_PASSWORD)");
    }
    if (!getAndreaniContract(destinationType)) {
        missing.push(
            destinationType === "branch"
                ? "contrato de envío a sucursal (ANDREANI_CONTRATO_SUCURSAL)"
                : "contrato de envío a domicilio (ANDREANI_CONTRATO)",
        );
    }

    const s = settings.andreaniSender;
    const o = settings.andreaniOrigin;
    if (!s.fullName || !s.documentNumber || !s.phone || !s.email) missing.push("datos del remitente");
    if (!o.postcode || !o.street || !o.number || !o.city) missing.push("dirección de origen");
    return missing;
}

/** Propuesta del formulario de etiqueta: bulto sugerido, destinatario y destino del pedido. */
export async function getAndreaniLabelDraft(order: OrderDTO): Promise<AndreaniLabelDraft> {
    await connectDB();
    const [units, settings] = await Promise.all([getPackageUnits(order), getShippingSettings()]);
    const { incompleteUnits, ...pkg } = suggestAndreaniPackage(units);

    // Se envía a la dirección de envío; los pedidos viejos o del admin a veces sólo tienen la de facturación
    const ship = order.shipping?.address ? order.shipping : order.billing;
    const street = splitStreetAddress(ship.address);
    const branch = order.shippingMethod.andreaniBranch;
    const destinationType =
        order.shippingMethod.method === "andreani_branch" || branch?.id ? "branch" : "home";

    const name = [order.shipping?.firstName || order.billing.firstName, order.shipping?.lastName || order.billing.lastName]
        .filter(Boolean)
        .join(" ");

    return {
        package: pkg,
        incompleteUnits,
        // Lo que pagó por los productos (con IVA), sin el envío
        declaredValue: Math.round(order.items.reduce((acc, i) => acc + (i.total || 0), 0)),
        destinationType,
        branchId: branch?.id || "",
        address: {
            postcode: ship.postcode || "",
            street: street.street,
            number: street.number,
            city: ship.city || "",
            region: ship.state || "",
            extra: street.extra,
        },
        recipient: {
            fullName: name,
            email: order.customerEmail || "",
            documentType: order.billing.document?.documentType || "DNI",
            documentNumber: order.billing.document?.number || "",
            phone: order.billing.phone || "",
        },
        missingConfig: getMissingAndreaniConfig(settings, destinationType),
    };
}
