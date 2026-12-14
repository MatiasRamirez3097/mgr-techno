import type { RmaCaseDTO } from "@/types/shared/rma";

const escape = (value: string) =>
    value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const date = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

const row = (label: string, value: string) =>
    value ? `<tr><th>${escape(label)}</th><td>${escape(value).replace(/\n/g, "<br />")}</td></tr>` : "";

/** Comprobante de ingreso de un equipo por garantía, para entregar al cliente. */
export function rmaReceiptTemplate(rma: RmaCaseDTO): string {
    const warranty =
        rma.inWarranty === null
            ? "A verificar"
            : rma.inWarranty
              ? `Vigente al ingreso (vence el ${date(rma.warrantyExpiresAt)})`
              : `Vencida el ${date(rma.warrantyExpiresAt)}`;

    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>${escape(rma.number)}</title>
<style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 11px; color: #111827; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 10px; }
    .brand { font-size: 22px; font-weight: 800; }
    .info { font-size: 10px; color: #334155; line-height: 1.5; }
    .title { text-align: right; }
    .title h1 { margin: 0; font-size: 18px; color: #0284c7; text-transform: uppercase; }
    .number { font-family: monospace; font-size: 16px; font-weight: 700; margin-top: 4px; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .5px; color: #475569; margin: 18px 0 6px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; vertical-align: top; padding: 6px 8px; border: 1px solid #e2e8f0; }
    th { width: 28%; background: #f8fafc; font-weight: 600; }
    .conditions { font-size: 9.5px; color: #334155; line-height: 1.5; margin-top: 6px; }
    .conditions li { margin-bottom: 3px; }
    .signatures { display: flex; gap: 40px; margin-top: 50px; }
    .signature { flex: 1; border-top: 1px solid #111827; padding-top: 4px; text-align: center; font-size: 10px; }
</style>
</head>
<body>
    <div class="header">
        <div>
            <div class="brand">MGR Techno</div>
            <div class="info">
                https://mgrtechno.com.ar<br />
                ventas@mgrtechno.com.ar<br />
                Rosario, Santa Fe, Argentina
            </div>
        </div>
        <div class="title">
            <h1>Ingreso por garantía</h1>
            <div class="number">${escape(rma.number)}</div>
            <div class="info">Fecha: ${date(rma.receivedAt ?? rma.createdAt)}</div>
        </div>
    </div>

    <h2>Cliente</h2>
    <table>
        ${row("Nombre", rma.customer.name)}
        ${row("Documento", rma.customer.document)}
        ${row("Teléfono", rma.customer.phone)}
        ${row("Email", rma.customer.email)}
    </table>

    <h2>Equipo</h2>
    <table>
        ${row("Producto", rma.productName)}
        ${row("Número de serie", rma.serialNumber)}
        ${row("Pedido", rma.orderId ? `#${rma.orderId.slice(-6).toUpperCase()}` : "")}
        ${row("Garantía", warranty)}
        ${row("Falla informada", rma.issue)}
        ${row("Accesorios entregados", rma.accessories || "Sin accesorios")}
    </table>

    <h2>Condiciones</h2>
    <ul class="conditions">
        <li>La garantía queda sujeta a la revisión del personal técnico. El ingreso del equipo no implica aceptación automática de la garantía.</li>
        <li>No cubre daños físicos, golpes, humedad, pines doblados, etiquetas de serie faltantes o alteradas ni intervención técnica ajena a MGR Techno.</li>
        <li>El resguardo de la información es responsabilidad del cliente. MGR Techno no se responsabiliza por pérdida de datos.</li>
        <li>Los gastos de envío de la gestión de garantía corren por cuenta del cliente.</li>
        <li>Podés consultar el estado en mgrtechno.com.ar/garantia con el número de RMA y tu documento.</li>
    </ul>

    <div class="signatures">
        <div class="signature">Firma del cliente</div>
        <div class="signature">Recibido por MGR Techno</div>
    </div>
</body>
</html>`;
}
