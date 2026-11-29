"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { buttonClass, inputClass } from "@/components/admin/ui/styles";
import type { ExpectedStock, StockCountDTO } from "@/types/shared/stockCount";

export const units = (n: number) => `${n} ${Math.abs(n) === 1 ? "unidad" : "unidades"}`;

export async function readJson<T>(res: Response): Promise<T> {
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Error de conexión");
    return body as T;
}

/** "Faltan 2" / "Sobran 3" / "Coincide" */
export function describeDifference(difference: number): string {
    if (difference === 0) return "Coincide";
    return difference < 0 ? `Faltan ${units(-difference)}` : `Sobran ${units(difference)}`;
}

export function Thumb({ image, name }: { image: string | null; name: string }) {
    if (!image) return <div className="h-12 w-12 shrink-0 rounded-lg bg-gray-800" />;
    return (
        <Image src={image} alt={name} width={48} height={48} className="h-12 w-12 shrink-0 rounded-lg bg-white object-contain" />
    );
}

export async function postCount(productId: string, counted: number): Promise<StockCountDTO> {
    const { data } = await readJson<{ data: StockCountDTO }>(
        await fetch("/api/admin/stock-counts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ productId, counted }),
        }),
    );
    return data;
}

export function CountInput({
    onSubmit,
    saving,
    label,
}: {
    onSubmit: (counted: number) => void;
    saving: boolean;
    label: string;
}) {
    const [value, setValue] = useState("");
    return (
        <form
            className="flex gap-2"
            onSubmit={(e) => {
                e.preventDefault();
                if (value === "") return;
                onSubmit(Number(value));
            }}
        >
            <input
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Contadas"
                className={`${inputClass} w-28`}
                aria-label={label}
            />
            <button type="submit" className={buttonClass.primary} disabled={value === "" || saving}>
                {saving ? "Guardando…" : "Guardar"}
            </button>
        </form>
    );
}

/**
 * Cuánto debería haber en el local y de dónde sale. Se muestra antes de contar: sabiendo cuántas
 * buscar, si falta alguna se busca en otro lado (apartados, depósito) antes de dar la diferencia.
 */
export function ExpectedStockInfo({ expected }: { expected: ExpectedStock }) {
    const parts = [`${expected.totalStock} en el sistema`];
    if (expected.pendingSalesUnits) parts.push(`− ${expected.pendingSalesUnits} en ventas escaneadas sin formalizar`);
    if (expected.deliveredUnallocatedUnits) {
        parts.push(`− ${expected.deliveredUnallocatedUnits} en pedidos entregados sin lote asignado`);
    }
    if (expected.allocatedUndeliveredUnits) {
        parts.push(`+ ${expected.allocatedUndeliveredUnits} asignadas a pedidos que no salieron`);
    }
    return (
        <div className="text-xs text-gray-500">
            <p>
                Debería haber <strong className="text-sm text-white">{expected.expected}</strong>
                {parts.length > 1 && <> ({parts.join(" ")})</>}.
            </p>
            {expected.reservedForOrdersUnits > 0 && (
                <p className="text-amber-300/90">
                    {expected.reservedForOrdersUnits === 1
                        ? "1 es de un pedido que todavía no salió"
                        : `${expected.reservedForOrdersUnits} son de pedidos que todavía no salieron`}
                    : fijate si está{expected.reservedForOrdersUnits === 1 ? "" : "n"} apartada
                    {expected.reservedForOrdersUnits === 1 ? "" : "s"}.
                </p>
            )}
        </div>
    );
}

/** Lo esperado de un producto elegido a mano o escaneado (los de la lista ya lo traen). */
export function useExpectedStock(productId: string | null): { expected: ExpectedStock | null; error: string | null } {
    const [state, setState] = useState<{ id: string; expected: ExpectedStock | null; error: string | null } | null>(
        null,
    );
    useEffect(() => {
        if (!productId) return;
        let cancelled = false;
        fetch(`/api/admin/stock-counts/expected?productId=${encodeURIComponent(productId)}`, { cache: "no-store" })
            .then((res) => readJson<{ data: ExpectedStock }>(res))
            .then(({ data }) => !cancelled && setState({ id: productId, expected: data, error: null }))
            .catch(
                (error) =>
                    !cancelled &&
                    setState({
                        id: productId,
                        expected: null,
                        error: error instanceof Error ? error.message : "Error",
                    }),
            );
        return () => {
            cancelled = true;
        };
    }, [productId]);
    if (!productId || state?.id !== productId) return { expected: null, error: null };
    return { expected: state.expected, error: state.error };
}

/** Lo esperado, o un aviso mientras carga / si falló */
export function ExpectedStockLoader({ productId }: { productId: string }) {
    const { expected, error } = useExpectedStock(productId);
    if (error) return <p className="text-xs text-red-300">No se pudo calcular cuánto debería haber: {error}</p>;
    if (!expected) return <p className="text-xs text-gray-500">Calculando cuánto debería haber…</p>;
    return <ExpectedStockInfo expected={expected} />;
}
