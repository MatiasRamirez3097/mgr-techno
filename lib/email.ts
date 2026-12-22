import { Resend } from "resend";
import { OrderDTO } from "@/types/shared/order";
import { generateVoucherToken } from "./auth";
const resend = new Resend(process.env.RESEND_API_KEY);

const EMAIL_THEME = {
    brand: "#d06823",
    background: "#030712",
    card: "#111827",
    border: "#374151",
    text: "#ffffff",
    muted: "#9ca3af",
    body: "#d1d5db",
};

// Para valores interpolados en el HTML del email (código de seguimiento, links)
const escapeHtml = (value: string) =>
    value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

function emailLayout({
    title,
    subtitle,
    content,
}: {
    title: string;
    subtitle?: string;
    content: string;
}) {
    return `
        <!DOCTYPE html>
        <html lang="es">
        <body style="margin:0;padding:0;background:${EMAIL_THEME.background};font-family:Arial,Helvetica,sans-serif;">
            <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                    <td align="center">

                        <div style="max-width:700px;margin:0 auto;padding:32px 16px;">
                            <div style="
                                background:${EMAIL_THEME.card};
                                border:1px solid ${EMAIL_THEME.border};
                                border-radius:16px;
                                overflow:hidden;
                            ">
                                <div style="
                                    height:4px;
                                    background:${EMAIL_THEME.brand};
                                "></div>

                                <div style="
                                    padding:32px;
                                    text-align:center;
                                    border-bottom:1px solid ${EMAIL_THEME.border};
                                    background:${EMAIL_THEME.background};
                                ">
                                    <h1 style="margin:0;color:white;font-size:30px;">
                                        MGR
                                        <span style="color:${EMAIL_THEME.brand}">
                                            TECHNO
                                        </span>
                                    </h1>

                                    ${
                                        subtitle
                                            ? `
                                            <p style="
                                                margin-top:12px;
                                                color:${EMAIL_THEME.muted};
                                            ">
                                                ${subtitle}
                                            </p>
                                        `
                                            : ""
                                    }
                                </div>

                                <div style="padding:32px;">
                                    <h2 style="margin-top:0;color:white;">
                                        ${title}
                                    </h2>

                                    ${content}
                                </div>

                                <div style="
                                    border-top:1px solid ${EMAIL_THEME.border};
                                    padding:24px;
                                    text-align:center;
                                    color:${EMAIL_THEME.muted};
                                    font-size:13px;
                                ">
                                    © ${new Date().getFullYear()} MGR TECHNO
                                    <br />
                                    Gracias por confiar en nosotros.
                                </div>
                            </div>
                        </div>

                    </td>
                </tr>
            </table>
        </body>
        </html>
    `;
}

function orderSummary(order: OrderDTO) {
    return `
        <div
            style="
                background:${EMAIL_THEME.card};
                border:1px solid ${EMAIL_THEME.brand};
                border-radius:12px;
                overflow:hidden;
            "
        >
            <div
                style="
                    padding:18px;
                    border-bottom:1px solid ${EMAIL_THEME.brand};
                    font-weight:600;
                    color:#ffffff;
                "
            >
                Resumen del pedido
            </div>

            <table
                width="100%"
                cellpadding="0"
                cellspacing="0"
                style="border-collapse:collapse;"
            >
                ${order.items
                    .map(
                        (item) => `
                        <tr>
                            <td
                                style="
                                    padding:14px 18px;
                                    border-bottom:1px solid ${EMAIL_THEME.border};
                                    color:#ffffff;
                                "
                            >
                                ${item.name}

                                <div
                                    style="
                                        color:${EMAIL_THEME.muted};
                                        font-size:13px;
                                        margin-top:4px;
                                    "
                                >
                                    Cantidad: ${item.quantity}
                                </div>
                            </td>

                            <td
                                align="right"
                                style="
                                    padding:14px 18px;
                                    border-bottom:1px solid ${EMAIL_THEME.border};
                                    color:#ffffff;
                                    font-weight:600;
                                "
                            >
                                $${item.total.toLocaleString("es-AR")}
                            </td>
                        </tr>
                    `,
                    )
                    .join("")}
            </table>

            <div
                style="
                    padding:20px 18px;
                    text-align:right;
                    font-size:24px;
                    font-weight:700;
                "
            >
                <span style="color:${EMAIL_THEME.muted}">
                    Total:
                </span>

                <span style="color:${EMAIL_THEME.brand}">
                    $${order.total.toLocaleString("es-AR")}
                </span>
            </div>
        </div>
    `;
}

export async function sendPasswordResetEmail(email: string, resetUrl: string) {
    await resend.emails.send({
        from: "MGR Techno <noreply@mgrtechno.com.ar>",
        to: email,
        subject: "Restablecer contraseña — MGR Techno",
        html: emailLayout({
            title: "Restablecer contraseña",
            subtitle: "Seguridad de tu cuenta",
            content: ` <p style=" color:${EMAIL_THEME.body}; line-height:1.7; margin-bottom:24px; " > Recibimos una solicitud para restablecer la contraseña de tu cuenta. </p> <p style=" color:${EMAIL_THEME.body}; line-height:1.7; margin-bottom:24px; " > Hacé click en el botón para continuar: </p> <div style="text-align:center;margin:32px 0;"> <a href="${resetUrl}" style=" display:inline-block; background:${EMAIL_THEME.brand}; color:#ffffff; text-decoration:none; padding:14px 28px; border-radius:10px; font-weight:600; font-size:15px; " > Restablecer contraseña </a> </div> <div style=" background:${EMAIL_THEME.background}; border:1px solid ${EMAIL_THEME.border}; border-radius:12px; padding:20px; margin-top:24px; " > <p style=" margin:0; color:${EMAIL_THEME.body}; line-height:1.6; " > Este enlace expira en <strong>1 hora</strong>. </p> <p style=" margin:12px 0 0; color:${EMAIL_THEME.muted}; line-height:1.6; " > Si no solicitaste este cambio, podés ignorar este email. </p> </div> `,
        }),
    });
}

export async function sendOrderConfirmationEmail(order: OrderDTO) {
    const isBankTransfer = order.payments[0].method === "bank_transfer";
    const isCard = order.payments[0].method === "mercadopago";

    // 1. Extraemos el ID corto para usarlo en el asunto, cuerpo y WhatsApp
    const shortOrderId = order.id.toString().slice(-6).toUpperCase();

    // 2. Preparamos el link de WhatsApp con el mensaje prearmado (URL encoded)
    const waNumber = "5493417223739";
    const waMessage = encodeURIComponent(
        `Hola, envío el comprobante de pago de mi pedido #${shortOrderId}`,
    );
    const whatsappUrl = `https://wa.me/${waNumber}?text=${waMessage}`;

    // Colores (por si los necesitabas mapear manual, aunque usas EMAIL_THEME)
    const brandColor = "#d06823";
    const backgroundColor = "#030712";
    const cardColor = "#111827";
    const borderColor = "#374151";
    const textMuted = "#9ca3af";

    await resend.emails.send({
        from: "MGR Techno <noreply@mgrtechno.com.ar>",
        to: order.customerEmail,
        subject: `Confirmamos tu pedido #${shortOrderId}`,
        html: emailLayout({
            title: "¡Gracias por tu compra!",
            subtitle: "Confirmación de pedido",
            content: `
    <p style="color:${EMAIL_THEME.body};line-height:1.7;">
        Recibimos correctamente tu pedido.
    </p>

    <div style="
        display:inline-block;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.brand};
        color:${EMAIL_THEME.brand};
        padding:10px 16px;
        border-radius:999px;
        font-weight:600;
        margin:16px 0 24px;
    ">
        Pedido #${shortOrderId}
    </div>

    ${orderSummary(order)}

    ${
        isBankTransfer
            ? `
        <div style="
            margin-top:24px;
            background:${EMAIL_THEME.background};
            border:1px solid ${EMAIL_THEME.brand};
            border-radius:12px;
            padding:20px;
        ">
            <h3 style="
                color:${EMAIL_THEME.brand};
                margin-top:0;
                margin-bottom:16px;
            ">
                💳 Datos para la transferencia
            </h3>

            <p style="
                color:${EMAIL_THEME.body};
                line-height:1.7;
                margin-top:0;
            ">
                Realizá la transferencia utilizando los siguientes datos. Una vez lista, envianos el comprobante por WhatsApp para procesar tu pedido.
            </p>

            <div style="
                background:${EMAIL_THEME.card};
                border:1px solid ${EMAIL_THEME.border};
                border-radius:10px;
                padding:16px;
                margin-top:16px;
            ">
                <div style="margin-bottom:12px;">
                    <div style="color:${EMAIL_THEME.muted};font-size:12px;">Titular</div>
                    <div style="color:${EMAIL_THEME.body};font-weight:600;">
                        ${process.env.BANK_OWNER}
                    </div>
                </div>

                <div style="margin-bottom:12px;">
                    <div style="color:${EMAIL_THEME.muted};font-size:12px;">Banco</div>
                    <div style="color:${EMAIL_THEME.body};font-weight:600;">
                        ${process.env.BANK_NAME}
                    </div>
                </div>

                <div style="margin-bottom:12px;">
                    <div style="color:${EMAIL_THEME.muted};font-size:12px;">Alias</div>
                    <div style="
                        color:${EMAIL_THEME.brand};
                        font-weight:700;
                        font-size:15px;
                    ">
                        ${process.env.BANK_ALIAS}
                    </div>
                </div>

                <div style="margin-bottom:12px;">
                    <div style="color:${EMAIL_THEME.muted};font-size:12px;">CBU</div>
                    <div style="
                        color:${EMAIL_THEME.body};
                        font-family:monospace;
                        font-size:14px;
                    ">
                        ${process.env.BANK_CBU}
                    </div>
                </div>

                <div>
                    <div style="color:${EMAIL_THEME.muted};font-size:12px;">Monto a transferir</div>
                    <div style="
                        color:${EMAIL_THEME.brand};                         font-size:20px;                         font-weight:700;                     ">                         $${order.total.toLocaleString("es-AR")}
                    </div>
                </div>
            </div>

            <!-- 🔥 NUEVO BOTÓN DE WHATSAPP -->
            <div style="margin-top: 24px; text-align: center;">
                <a href="${whatsappUrl}" target="_blank" style="
                    display: inline-block;
                    background-color: ${EMAIL_THEME.brand};
                    color: #ffffff;
                    text-decoration: none;
                    font-weight: 600;
                    padding: 14px 24px;
                    border-radius: 8px;
                    font-size: 15px;
                ">
                    📲 Enviar comprobante por WhatsApp
                </a>
            </div>
            
            <p style="
                color:${EMAIL_THEME.muted};
                font-size:12px;
                margin-top:16px;
                margin-bottom:0;
                text-align: center;
            ">
                O escribinos al +54 9 341 722-3739
            </p>
        </div>
    `
            : `
        <div style="
            margin-top:24px;
            background:${EMAIL_THEME.background};
            border:1px solid ${EMAIL_THEME.border};
            border-radius:12px;
            padding:20px;
        ">
            ${
                isCard
                    ? `Elegiste pagar con tarjeta de crédito. Cuando se acredite el pago te avisamos por email y preparamos tu pedido.<br><br>
            Si no llegaste a completar el pago, <a href="https://wa.me/${waNumber}" style="color:${EMAIL_THEME.brand};">escribinos por WhatsApp</a> con tu número de pedido y te ayudamos.`
                    : "Nos contactaremos con vos a la brevedad para coordinar el pago y la entrega."
            }
        </div>
        `
    }
`,
        }),
    });
}

export async function sendPaymentConfirmedEmail(order: OrderDTO) {
    await resend.emails.send({
        from: "MGR Techno <noreply@mgrtechno.com.ar>",
        to: order.customerEmail,
        subject: `Pago confirmado - Pedido #${order.id.toString().slice(-6).toUpperCase()}`,
        html: emailLayout({
            title: "¡Pago confirmado!",
            subtitle: "Pago acreditado",
            content: `
    <p style="color:${EMAIL_THEME.body};line-height:1.7;">
        Hola ${order.billing.firstName},
        recibimos correctamente el pago de tu pedido.
    </p>

    <div style="
        display:inline-block;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.brand};
        color:${EMAIL_THEME.brand};
        padding:10px 16px;
        border-radius:999px;
        font-weight:600;
        margin:16px 0 24px;
    ">
        Pedido #${order.id.toString().slice(-6).toUpperCase()}
    </div>

    <p style="color:${EMAIL_THEME.body};line-height:1.7;">
        Ya comenzamos a preparar tu compra.
    </p>

    ${orderSummary(order)}

    <div style="
        margin-top:24px;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.border};
        border-radius:12px;
        padding:20px;
    ">
        ${
            order.shippingMethod.method === "local_pickup"
                ? "Te avisaremos apenas el pedido esté listo para retirar."
                : "Te notificaremos nuevamente cuando el pedido sea despachado."
        }
    </div>
`,
        }),
    });
}

// ==========================================
// NUEVOS CORREOS: LOGÍSTICA Y CIERRE
// ==========================================

/**
 * Aviso de pedido despachado. Con código de seguimiento lo muestra; con link
 * (sólo correos con seguimiento web, ver buildTrackingUrl) agrega el botón.
 */
export async function sendOrderShippedEmail(
    order: OrderDTO,
    trackingUrl: string | null = null,
) {
    const trackingCode = order.shippingMethod.trackingCode;

    await resend.emails.send({
        from: "MGR Techno <noreply@mgrtechno.com.ar>",
        to: order.customerEmail,
        subject: `Tu pedido está en camino 🚚 - #${order.id.toString().slice(-6).toUpperCase()}`,
        html: emailLayout({
            title: "¡Tu pedido fue despachado!",
            subtitle: "Actualización de envío",
            content: `
    <p style="color:${EMAIL_THEME.body};line-height:1.7;">
        Hola ${order.billing.firstName}, tenemos buenas noticias:
        <strong>tu pedido ya fue entregado al correo / cadetería y está en camino.</strong>
    </p>

    <div style="
        display:inline-block;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.brand};
        color:${EMAIL_THEME.brand};
        padding:10px 16px;
        border-radius:999px;
        font-weight:600;
        margin:16px 0 24px;
    ">
        Pedido #${order.id.toString().slice(-6).toUpperCase()}
    </div>

    ${orderSummary(order)}

    <div style="
        margin-top:24px;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.brand};
        border-radius:12px;
        padding:20px;
    ">
        <h3 style="color:${EMAIL_THEME.brand};margin-top:0;margin-bottom:12px;">
            📦 Información de envío
        </h3>
        
        <p style="color:${EMAIL_THEME.body};margin:0;line-height:1.6;">
            <strong>Método:</strong> ${
                order.shippingMethod.method === "andreani"
                    ? "Andreani"
                    : order.shippingMethod.method === "andreani_branch"
                      ? "Andreani (retiro en sucursal)"
                      : order.shippingMethod.method === "viacargo"
                        ? "Vía Cargo"
                        : "Cadetería (Rosario)"
            }<br>
            ${
                order.shippingMethod.method === "andreani_branch" && order.shippingMethod.andreaniBranch
                    ? `<strong>Retirás en:</strong> ${escapeHtml(
                          [order.shippingMethod.andreaniBranch.name, order.shippingMethod.andreaniBranch.address]
                              .filter(Boolean)
                              .join(" — "),
                      )}<br>
            <span style="color:${EMAIL_THEME.muted};font-size:14px;">Para retirarlo, presentá tu DNI en la sucursal.</span>`
                    : ""
            }
        </p>

        ${
            trackingCode
                ? `
        <div style="margin-top:16px;padding-top:16px;border-top:1px solid ${EMAIL_THEME.border};">
            <p style="color:${EMAIL_THEME.muted};font-size:14px;margin:0 0 4px;">Código de seguimiento</p>
            <p style="color:${EMAIL_THEME.body};font-size:16px;font-weight:600;font-family:monospace;margin:0;letter-spacing:0.5px;">
                ${escapeHtml(trackingCode)}
            </p>
            ${
                trackingUrl
                    ? `
            <div style="text-align:center;margin:20px 0 4px;">
                <a href="${escapeHtml(trackingUrl)}" target="_blank" style="
                    display:inline-block;
                    background:${EMAIL_THEME.brand};
                    color:#ffffff;
                    text-decoration:none;
                    padding:14px 28px;
                    border-radius:10px;
                    font-weight:600;
                    font-size:15px;
                ">
                    Seguir mi envío
                </a>
            </div>`
                    : ""
            }
        </div>
        `
                : ""
        }
    </div>
`,
        }),
    });
}

export async function sendReadyForPickupEmail(order: OrderDTO) {
    await resend.emails.send({
        from: "MGR Techno <noreply@mgrtechno.com.ar>",
        to: order.customerEmail,
        subject: `Tu pedido está listo para retirar 📦 - #${order.id.toString().slice(-6).toUpperCase()}`,
        html: emailLayout({
            title: "¡Tu pedido te espera!",
            subtitle: "Listo para retirar",
            content: `
    <p style="color:${EMAIL_THEME.body};line-height:1.7;">
        Hola ${order.billing.firstName},
        ya terminamos de preparar tu compra. <strong>¡Podés pasar a retirarla cuando quieras!</strong>
    </p>

    <div style="
        display:inline-block;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.brand};
        color:${EMAIL_THEME.brand};
        padding:10px 16px;
        border-radius:999px;
        font-weight:600;
        margin:16px 0 24px;
    ">
        Pedido #${order.id.toString().slice(-6).toUpperCase()}
    </div>

    ${orderSummary(order)}

    <div style="
        margin-top:24px;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.brand};
        border-radius:12px;
        padding:20px;
    ">
        <h3 style="color:${EMAIL_THEME.brand};margin-top:0;margin-bottom:12px;">
            📍 Dónde y cómo retirar
        </h3>
        
        <p style="color:${EMAIL_THEME.body};margin:0;line-height:1.6;">
            Te esperamos en <strong>Caaguazú 3971, Rosario</strong>.<br><br>
            Para poder entregarte el pedido de forma rápida y segura, te pedimos que vengas con tu <strong>DNI</strong> y el <strong>número de pedido</strong> indicado en este correo.
        </p>
    </div>
`,
        }),
    });
}

export async function sendOrderCompletedEmail(order: OrderDTO) {
    await resend.emails.send({
        from: "MGR Techno <noreply@mgrtechno.com.ar>",
        to: order.customerEmail,
        subject: `¡Gracias por elegirnos! 🎉 - Pedido #${order.id.toString().slice(-6).toUpperCase()}`,
        html: emailLayout({
            title: "¡Compra finalizada!",
            subtitle: "Gracias por tu confianza",
            content: `
    <p style="color:${EMAIL_THEME.body};line-height:1.7;">
        Hola ${order.billing.firstName},
        esperamos que estés disfrutando a pleno tus nuevos productos. ¡Gracias por confiar en MGR Techno para armar tu setup!
    </p>

    <div style="
        display:inline-block;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.brand};
        color:${EMAIL_THEME.brand};
        padding:10px 16px;
        border-radius:999px;
        font-weight:600;
        margin:16px 0 24px;
    ">
        Pedido #${order.id.toString().slice(-6).toUpperCase()} completado
    </div>

    ${orderSummary(order)}

    <div style="
        margin-top:24px;
        background:${EMAIL_THEME.card};
        border:1px solid ${EMAIL_THEME.border};
        border-radius:12px;
        padding:20px;
    ">
        <h3 style="color:#ffffff;margin-top:0;margin-bottom:12px;font-size:16px;">
            ¿Tuviste algún problema?
        </h3>
        
        <p style="color:${EMAIL_THEME.muted};margin:0;line-height:1.6;font-size:14px;">
            Si necesitás usar la garantía, podés iniciar el trámite en mgrtechno.com.ar/garantia. Si tenés alguna duda sobre la instalación de tus componentes, escribinos por WhatsApp al +54 9 341 722-3739.
        </p>
    </div>
`,
        }),
    });
}

export async function sendFiscalInvoiceEmail(order: any, voucher: any) {
    const isCreditNote = voucher.type === "credit_note";
    const title = isCreditNote
        ? "Nota de Crédito generada"
        : "Tu Factura de Compra";
    const voucherLabel = isCreditNote
        ? "Nota de Crédito"
        : `Factura ${voucher.fiscalData?.fiscalType ?? ""}`;

    // Lógica para el nombre del archivo (para mostrarlo en el texto del email)
    const formattedNumber = String(
        voucher.voucherNumber || voucher.number,
    ).padStart(8, "0");
    const pos = voucher.fiscalData?.fiscalPointOfSale || "0000";
    const fileName =
        voucher.type === "fiscal_invoice"
            ? `Factura_${pos}-${formattedNumber}.pdf`
            : `Comprobante_${voucher.number}.pdf`;

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const voucherId = voucher._id?.toString() || voucher.id;

    // ==========================================
    // SOLUCIÓN DEFINITIVA: LINK LIMPIO SIN PARÁMETROS
    // ==========================================
    const token = generateVoucherToken(voucherId);
    const downloadLink = `${baseUrl}/api/public/vouchers/${voucherId}/download?token=${token}`;

    try {
        const { data, error } = await resend.emails.send({
            from: "MGR Techno <noreply@mgrtechno.com.ar>",
            to: order.customerEmail,
            subject: `${title} - Pedido #${order.id.toString().slice(-6).toUpperCase()}`,
            html: emailLayout({
                title: title,
                subtitle: "Comprobante Fiscal Electrónico",
                content: `
    <p style="color:${EMAIL_THEME.body};line-height:1.7;">
        Hola ${order.billing.firstName}, adjuntamos tu comprobante fiscal. 
        <strong>Podés descargar el archivo "${fileName}" haciendo clic abajo.</strong>
    </p>

    <div style="
        display:inline-block;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.brand};
        color:${EMAIL_THEME.brand};
        padding:10px 16px;
        border-radius:999px;
        font-weight:600;
        margin:16px 0 24px;
    ">
        Pedido #${order.id.toString().slice(-6).toUpperCase()}
    </div>

    <div style="
        margin-top:10px;
        background:${EMAIL_THEME.card};
        border:1px solid ${EMAIL_THEME.border};
        border-radius:12px;
        padding:24px;
    ">
        <h3 style="color:#ffffff;margin-top:0;margin-bottom:16px;font-size:16px;border-bottom:1px solid ${EMAIL_THEME.border};padding-bottom:12px;">
            📄 Detalles del Comprobante
        </h3>
        
        <div style="color:${EMAIL_THEME.body};line-height:1.8;font-size:14px;">
            <strong>Tipo:</strong> ${voucherLabel}<br>
            <strong>Número:</strong> ${voucher.fiscalData?.fiscalType}-${formattedNumber}<br>
            <strong>CAE:</strong> ${voucher.fiscalData?.cae || "-"}<br>
        </div>

        ${
            downloadLink
                ? `
        <div style="margin-top:32px;text-align:center;">
            <a href="${downloadLink}" 
               style="
                   display:inline-block;
                   background:${EMAIL_THEME.brand};
                   color:#ffffff;
                   text-decoration:none;
                   padding:14px 28px;
                   border-radius:8px;
                   font-weight:600;
                   font-size:16px;
               "
               target="_blank"
            >
                🔗 Ver y Descargar Factura
            </a>
        </div>
        `
                : `
        <p style="color:${EMAIL_THEME.muted};font-size:13px;margin-top:20px;text-align:center;">
            * El comprobante estará disponible para descargar pronto.
        </p>
        `
        }
    </div>

    <p style="color:${EMAIL_THEME.muted};font-size:13px;margin-top:24px;">
        Este documento cumple con las normativas vigentes de AFIP. Conservalo ante cualquier eventualidad o reclamo de garantía.
    </p>
`,
            }),
        });

        if (error) {
            console.error("Resend devolvió un error:", error);
            throw error;
        }

        console.log("Email enviado exitosamente, ID:", data?.id);
        return data;
    } catch (err) {
        console.error("Fallo general enviando email de factura:", err);
        throw err;
    }
}

export async function sendMagicLinkEmail({
    to,
    url,
}: {
    to: string;
    url: string;
}) {
    // 1. Armamos el contenido HTML específico para el login
    const emailContent = `
        <p style="color: ${EMAIL_THEME.muted}; font-size: 16px; line-height: 1.6; margin-bottom: 24px;">
            Hacé clic en el botón de abajo para ingresar de forma segura a tu cuenta. No vas a necesitar contraseña.
        </p>
        
        <div style="text-align: center; margin: 32px 0;">
            <a href="${url}" style="
                background-color: ${EMAIL_THEME.brand};
                color: #ffffff;
                padding: 16px 32px;
                text-decoration: none;
                border-radius: 12px;
                font-weight: bold;
                font-size: 16px;
                display: inline-block;
            ">
                Iniciar sesión ahora
            </a>
        </div>

        <p style="color: ${EMAIL_THEME.muted}; font-size: 14px; line-height: 1.5; margin-bottom: 8px;">
            Este enlace es único y <strong>caducará en 15 minutos</strong>.
        </p>

        <p style="color: #6b7280; font-size: 13px; line-height: 1.5; margin-top: 32px; padding-top: 24px; border-top: 1px solid ${EMAIL_THEME.border};">
            Si el botón no funciona, copiá y pegá este enlace en tu navegador:<br/>
            <a href="${url}" style="color: ${EMAIL_THEME.brand}; word-break: break-all;">${url}</a>
        </p>

        <p style="color: #6b7280; font-size: 13px; line-height: 1.5; margin-top: 16px;">
            Si no solicitaste este correo, podés ignorarlo de forma segura. Alguien más podría haber ingresado tu correo por error.
        </p>
    `;

    // 2. Lo pasamos por tu layout
    const finalHtml = emailLayout({
        title: "Tu enlace de acceso",
        subtitle: "Solicitaste iniciar sesión en MGR TECHNO",
        content: emailContent,
    });

    // 3. Acá usás tu proveedor de correos (Resend, Nodemailer, SendGrid, etc.)
    // Ejemplo genérico asumiendo que usás Nodemailer o Resend:

    await resend.emails.send({
        from: "MGR Techno <no-reply@mgrtechno.com.ar>",
        to: to,
        subject: "Iniciá sesión en MGR TECHNO",
        html: finalHtml,
    });
}

export async function sendOrderCancelledEmail(order: OrderDTO) {
    await resend.emails.send({
        from: "MGR Techno <noreply@mgrtechno.com.ar>",
        to: order.customerEmail,
        subject: `Pedido Cancelado ❌ - #${order.id.toString().slice(-6).toUpperCase()}`,
        html: emailLayout({
            title: "Pedido Cancelado",
            subtitle: "Actualización sobre tu compra",
            content: `
    <p style="color:${EMAIL_THEME.body};line-height:1.7;">
        Hola ${order.billing.firstName},
        te informamos que tu pedido ha sido cancelado.
    </p>

    <div style="
        display:inline-block;
        background:${EMAIL_THEME.background};
        border:1px solid #ef4444; /* Borde rojo */
        color:#ef4444; /* Texto rojo */
        padding:10px 16px;
        border-radius:999px;
        font-weight:600;
        margin:16px 0 24px;
    ">
        Pedido #${order.id.toString().slice(-6).toUpperCase()}
    </div>

    ${orderSummary(order)}

    <div style="
        margin-top:24px;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.border};
        border-radius:12px;
        padding:20px;
    ">
        <h3 style="color:#ffffff;margin-top:0;margin-bottom:12px;font-size:16px;">
            ¿Qué sucede ahora?
        </h3>
        <p style="color:${EMAIL_THEME.body};line-height:1.7;margin:0;">
            Si ya habías realizado un pago, el reembolso se procesará a la brevedad dependiendo del método utilizado. 
            Si tenés alguna duda o creés que esto es un error, contactanos por WhatsApp al +54 9 341 722-3739.
        </p>
    </div>
`,
        }),
    });
}

/** Aviso al cliente de un cambio de estado de su caso de garantía (ver lib/rma/rmaEmail.ts). */
export async function sendRmaStatusEmail(
    to: string,
    content: { subject: string; title: string; paragraphs: string[] },
    data: { number: string; productName: string; serialNumber: string },
) {
    const siteUrl = "https://mgrtechno.com.ar";
    const { error } = await resend.emails.send({
        from: "MGR Techno <noreply@mgrtechno.com.ar>",
        to,
        subject: content.subject,
        html: emailLayout({
            title: escapeHtml(content.title),
            subtitle: `Garantía ${escapeHtml(data.number)}`,
            content: `
    ${content.paragraphs
        .map((p) => `<p style="color:${EMAIL_THEME.body};line-height:1.7;white-space:pre-line;">${escapeHtml(p)}</p>`)
        .join("")}

    <div style="
        margin:24px 0;
        background:${EMAIL_THEME.background};
        border:1px solid ${EMAIL_THEME.border};
        border-radius:12px;
        padding:16px 20px;
        color:${EMAIL_THEME.body};
        line-height:1.7;
    ">
        <strong style="color:${EMAIL_THEME.brand};">Caso ${escapeHtml(data.number)}</strong><br />
        ${escapeHtml(data.productName)}
        ${data.serialNumber ? `<br /><span style="color:${EMAIL_THEME.muted};">S/N ${escapeHtml(data.serialNumber)}</span>` : ""}
    </div>

    <a href="${siteUrl}/garantia/estado" style="
        display:inline-block;
        background:${EMAIL_THEME.brand};
        color:white;
        padding:12px 20px;
        border-radius:10px;
        text-decoration:none;
        font-weight:600;
    ">Consultar el estado</a>
`,
        }),
    });
    if (error) throw new Error(error.message);
}
