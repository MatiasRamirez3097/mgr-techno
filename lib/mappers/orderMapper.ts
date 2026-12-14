import type { OrderDTO } from "@/types/shared/order";
import type { OrderDB, OrderItemDB } from "@/types/backend/order";

export function mapOrderToDTO(order: OrderDB): OrderDTO {
    return {
        id: order._id.toString(),
        customerId: order.customerId ? order.customerId.toString() : null,
        customerEmail: order.customerEmail ?? "",
        source: order.source ?? "admin",
        rmaCaseId: order.rmaCaseId ? order.rmaCaseId.toString() : null,
        status: order.status,
        billing: {
            firstName: order.billing?.firstName || "",
            lastName: order.billing?.lastName || "",
            address: order.billing?.address || "",
            city: order.billing?.city || "",
            state: order.billing?.state || "",
            postcode: order.billing?.postcode || "",
            phone: order.billing?.phone || "",
            country: order.billing?.country || "AR",
            document: {
                documentType: order.billing?.document?.documentType || "",
                number: order.billing?.document?.number || "",
            },
        },
        shipping: {
            firstName: order.shipping?.firstName || "",
            lastName: order.shipping?.lastName || "",
            address: order.shipping?.address || "",
            city: order.shipping?.city || "",
            state: order.shipping?.state || "",
            postcode: order.shipping?.postcode || "",
            country: order.shipping?.country || "AR",
        },
        items:
            order.items.map((item: any) => ({
                productId: item.productId.toString(),
                name: item.name,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                total: item.total,
                isBundle: Boolean(item.isBundle),
                bundleComponents:
                    item.bundleComponents?.map((c: any) => ({
                        productId: c.productId.toString(),
                        name: c.name,
                        quantityPerBundle: c.quantityPerBundle,
                        totalQuantity: c.totalQuantity,
                    })) || [],
                // NUEVO: Agregamos las asignaciones si existen
                allocations:
                    item.allocations?.map((alloc: any) => {
                        // Verificamos si inventoryItemId está populado como un objeto
                        const isPopulated =
                            alloc.inventoryItemId &&
                            typeof alloc.inventoryItemId === "object";

                        return {
                            inventoryItemId: isPopulated
                                ? alloc.inventoryItemId._id.toString()
                                : alloc.inventoryItemId.toString(),
                            quantity: alloc.quantity,
                            serialNumber: isPopulated
                                ? alloc.inventoryItemId.serialNumber
                                : undefined,
                            // 🔥 NUEVO: Pasamos la falla al frontend
                            defectDescription: isPopulated
                                ? alloc.inventoryItemId.defectDescription
                                : undefined,
                            componentProductId: alloc.componentProductId
                                ? alloc.componentProductId.toString()
                                : isPopulated && alloc.inventoryItemId.productId
                                  ? alloc.inventoryItemId.productId.toString()
                                  : undefined,
                            componentName: alloc.componentName || undefined,
                        };
                    }) || [],
            })) || [],
        payments:
            order.payments.map((p) => ({
                id: p._id.toString(),
                method: p.method,
                status: p.status,
                amount: p.amount,
                paidAt: p.paidAt ? p.paidAt.toISOString() : "",
            })) || [],
        paymentStatus: order.paymentStatus || "",
        shippingMethod: {
            method: order.shippingMethod.method,
            cost: order.shippingMethod.cost,
            trackingCode: order.shippingMethod.trackingCode || undefined,
            ...(order.shippingMethod.andreaniBranch?.id
                ? {
                      andreaniBranch: {
                          id: order.shippingMethod.andreaniBranch.id,
                          name: order.shippingMethod.andreaniBranch.name || undefined,
                          address: order.shippingMethod.andreaniBranch.address || undefined,
                      },
                  }
                : {}),
        },
        // labelUrl no sale: la etiqueta se baja por /api/admin/orders/[id]/andreani-label
        shippingLabel: order.shippingLabel?.createdAt
            ? {
                  carrier: order.shippingLabel.carrier,
                  manual: Boolean(order.shippingLabel.manual),
                  shipmentNumber: order.shippingLabel.shipmentNumber || null,
                  status: order.shippingLabel.status || null,
                  destinationType: order.shippingLabel.destinationType,
                  branchId: order.shippingLabel.branchId || null,
                  package: {
                      kilos: order.shippingLabel.package?.kilos ?? 0,
                      largo: order.shippingLabel.package?.largo ?? 0,
                      ancho: order.shippingLabel.package?.ancho ?? 0,
                      alto: order.shippingLabel.package?.alto ?? 0,
                  },
                  declaredValue: order.shippingLabel.declaredValue ?? 0,
                  createdAt: new Date(order.shippingLabel.createdAt).toISOString(),
              }
            : null,
        subtotal: order.subtotal,
        total: order.total,
        datePaid: order.datePaid ? order.datePaid.toISOString() : null,
        notes: order.notes || "",
        vouchers:
            order.vouchers?.map((p: any) => ({
                id: p._id.toString(),
                type: p.type,
                number: p.number,
                generatedAt: p.generatedAt.toISOString(),
                url: p.url || "",
                publicId: p.publicId || "",
                fiscalData: p.fiscalData ? p.fiscalData : {},
            })) || [],
        createdAt: order.createdAt.toISOString(),
        updatedAt: order.updatedAt.toISOString(),
        inventoryAllocatedAt: order.inventoryAllocatedAt?.toISOString() || null,
    };
}
