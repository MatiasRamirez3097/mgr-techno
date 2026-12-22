import { z } from "zod";
import { RMA_RESOLUTIONS, RMA_STATUSES, RMA_UNIT_DESTINATIONS } from "@/lib/rma/rma";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "ID inválido");
const optionalId = objectId.optional().nullable();

export const createRmaCaseSchema = z.object({
    inventoryItemId: optionalId,
    orderId: optionalId,
    productId: optionalId,
    // Serial tipeado: se busca la unidad; si no está cargada, queda como texto
    serialNumber: z.string().trim().max(100).optional().default(""),
    // Número de pedido como lo conoce el cliente (los últimos 6 caracteres) o el id completo
    orderRef: z.string().trim().max(30).optional().default(""),
    // Si no hay producto vinculado, el nombre que se cargó a mano
    productName: z.string().trim().max(200).optional().default(""),
    customer: z.object({
        name: z.string().trim().max(200).optional().default(""),
        email: z.union([z.literal(""), z.email("Email inválido")]).optional().default(""),
        phone: z.string().trim().max(50).optional().default(""),
        document: z.string().trim().max(30).optional().default(""),
    }),
    issue: z.string().trim().min(5, "Describí la falla").max(3000),
    accessories: z.string().trim().max(500).optional().default(""),
    // Desde el panel: el equipo ya está en el local
    alreadyReceived: z.boolean().optional().default(false),
});

export const updateRmaStatusSchema = z
    .object({
        status: z.enum(RMA_STATUSES),
        note: z.string().trim().max(2000).optional().default(""),
        // La nota se muestra al cliente en la consulta de estado
        notePublic: z.boolean().optional().default(false),
        // Avisar al cliente por email (sólo en los estados de lib/rma/rmaEmail.ts)
        notifyCustomer: z.boolean().optional().default(true),
        resolution: z.enum(RMA_RESOLUTIONS).optional(),
        unitDestination: z.enum(RMA_UNIT_DESTINATIONS).optional(),
    })
    .refine((d) => d.status !== "resolved" || d.resolution, {
        message: "Elegí la resolución",
        path: ["resolution"],
    });

export const addRmaNoteSchema = z.object({
    text: z.string().trim().min(1, "Escribí la nota").max(2000),
    public: z.boolean().optional().default(false),
});

export type CreateRmaCaseInput = z.infer<typeof createRmaCaseSchema>;

/** Solicitud desde la tienda: el cliente se identifica con su documento. */
export const storeRmaRequestSchema = z
    .object({
        name: z.string().trim().min(3, "Ingresá tu nombre").max(200),
        document: z.string().trim().min(6, "Ingresá tu DNI o CUIT").max(20),
        email: z.email("Email inválido").max(200),
        phone: z.string().trim().min(6, "Ingresá un teléfono").max(50),
        orderRef: z.string().trim().max(30).optional().default(""),
        serialNumber: z.string().trim().max(100).optional().default(""),
        productName: z.string().trim().max(200).optional().default(""),
        issue: z.string().trim().min(20, "Contanos un poco más de la falla (al menos 20 caracteres)").max(3000),
        // Trampa para bots: tiene que venir vacío
        website: z.string().max(0).optional().default(""),
    })
    .refine((d) => d.orderRef || d.serialNumber || d.productName, {
        message: "Indicá el número de pedido, el número de serie o el producto",
        path: ["orderRef"],
    });

export const publicRmaStatusSchema = z.object({
    number: z.string().trim().max(20),
    document: z.string().trim().min(6).max(20),
});
