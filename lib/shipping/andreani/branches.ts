/**
 * Sucursales de Andreani (GET /v2/sucursales?codigoPostal=XXXX, público).
 * El parser es tolerante: toma el id y arma nombre y dirección con lo que venga.
 * Para retirar sólo sirven las de canal B2C o DMS (B2B y CDS no atienden retiros de clientes).
 * El canal manda por sobre datosAdicionales.entregaEnvios: hay sucursales DMS que figuran con false.
 */

const PICKUP_CHANNELS = new Set(["B2C", "DMS"]);

export interface AndreaniBranch {
    id: string;
    name: string;
    address: string;
    hours?: string;
}

type RawAddress = {
    calle?: string;
    numero?: string | number;
    localidad?: string;
    provincia?: string;
    region?: string;
    codigoPostal?: string;
};

type RawBranch = {
    id?: string | number;
    codigo?: string | number;
    numero?: string | number;
    descripcion?: string;
    nombre?: string;
    direccion?: RawAddress | string;
    horarioDeAtencion?: string;
    datosAdicionales?: { admiteRetiro?: boolean; entregaEnvios?: boolean; seHaceAtencionAlCliente?: boolean };
    canal?: string;
};

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

function formatAddress(direccion: RawBranch["direccion"]): string {
    if (typeof direccion === "string") return direccion.trim();
    if (!direccion) return "";
    const street = [text(direccion.calle), text(direccion.numero)].filter(Boolean).join(" ");
    const city = text(direccion.localidad);
    const cp = text(direccion.codigoPostal);
    return [street, city, cp && `(${cp})`].filter(Boolean).join(", ").replace(", (", " (");
}

/** Sucursales donde el cliente puede retirar, normalizadas; descarta las que no tienen id o no son de canal B2C/DMS. */
export function parseAndreaniBranches(data: unknown): AndreaniBranch[] {
    const d = data as { content?: unknown; sucursales?: unknown } | unknown[] | null;
    const list: unknown[] = Array.isArray(d)
        ? d
        : Array.isArray(d?.content)
          ? d.content
          : Array.isArray(d?.sucursales)
            ? d.sucursales
            : [];

    const seen = new Set<string>();
    const branches: AndreaniBranch[] = [];
    for (const raw of list as RawBranch[]) {
        if (!raw || typeof raw !== "object") continue;
        const id = text(raw.id) || text(raw.codigo) || text(raw.numero);
        if (!id || seen.has(id)) continue;
        if (!PICKUP_CHANNELS.has(text(raw.canal).toUpperCase())) continue;
        seen.add(id);

        const address = formatAddress(raw.direccion);
        branches.push({
            id,
            name: text(raw.descripcion) || text(raw.nombre) || `Sucursal ${id}`,
            address,
            ...(text(raw.horarioDeAtencion) ? { hours: text(raw.horarioDeAtencion) } : {}),
        });
    }
    return branches;
}
