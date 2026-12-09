/**
 * Bulto único sugerido para la etiqueta de Andreani a partir de los productos del pedido.
 * Es una propuesta: el admin la corrige antes de generar (a veces usa una caja más grande).
 */

export interface PackageUnit {
    // kg
    weight?: number | null;
    // cm
    length?: number | null;
    width?: number | null;
    height?: number | null;
    quantity: number;
}

export interface AndreaniPackage {
    kilos: number;
    // cm
    largo: number;
    ancho: number;
    alto: number;
}

export interface SuggestedPackage extends AndreaniPackage {
    // Unidades sin peso o sin medidas cargadas: la sugerencia se queda corta
    incompleteUnits: number;
}

const positive = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

// Sin datos de ningún producto se propone una caja chica; el admin la ajusta
const FALLBACK_PACKAGE: AndreaniPackage = { kilos: 1, largo: 30, ancho: 20, alto: 10 };

/**
 * Peso: la suma. Medidas: cada producto acostado sobre su cara más grande y apilados,
 * o sea largo y ancho = los mayores, alto = la suma de los lados más cortos. Sumar las
 * tres medidas de cada producto daría una caja absurda.
 */
export function suggestAndreaniPackage(units: PackageUnit[]): SuggestedPackage {
    let kilos = 0;
    let largo = 0;
    let ancho = 0;
    let alto = 0;
    let incompleteUnits = 0;

    for (const unit of units) {
        const qty = Math.max(0, Math.floor(unit.quantity) || 0);
        if (!qty) continue;
        const weight = positive(unit.weight);
        const [a, b, c] = [positive(unit.length), positive(unit.width), positive(unit.height)].sort((x, y) => y - x);
        if (!weight || !c) incompleteUnits += qty;

        kilos += weight * qty;
        largo = Math.max(largo, a);
        ancho = Math.max(ancho, b);
        alto += c * qty;
    }

    return {
        kilos: kilos > 0 ? Math.ceil(kilos * 100) / 100 : FALLBACK_PACKAGE.kilos,
        largo: largo > 0 ? Math.ceil(largo) : FALLBACK_PACKAGE.largo,
        ancho: ancho > 0 ? Math.ceil(ancho) : FALLBACK_PACKAGE.ancho,
        alto: alto > 0 ? Math.ceil(alto) : FALLBACK_PACKAGE.alto,
        incompleteUnits,
    };
}

/** Volumen en cm³ (lo que Andreani pide como `volumenCM`). */
export const packageVolumeCm3 = (pkg: Pick<AndreaniPackage, "largo" | "ancho" | "alto">) =>
    Math.ceil(pkg.largo * pkg.ancho * pkg.alto);
