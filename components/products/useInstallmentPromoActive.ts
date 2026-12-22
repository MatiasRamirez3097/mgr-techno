"use client";

import { useSyncExternalStore } from "react";
import {
    hasActiveInstallmentPromo,
    type InstallmentPromoInput,
} from "@/lib/pricing";

const subscribe = () => () => {};

/**
 * Vigencia de la promo de cuotas evaluada en el navegador. Las páginas se
 * cachean (la ficha, una hora), así que lo que vino del servidor puede estar
 * vencido. `serverActive` es lo que se renderizó en el servidor: se usa para
 * hidratar sin diferencias y después se corrige con la hora real.
 */
export function useInstallmentPromoActive(
    promo: InstallmentPromoInput,
    serverActive?: boolean,
) {
    return useSyncExternalStore(
        subscribe,
        () => hasActiveInstallmentPromo(promo),
        () => serverActive ?? hasActiveInstallmentPromo(promo),
    );
}
