"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FormSection } from "@/components/admin/ui/FormSection";
import { SectionNav, type SectionNavItem } from "@/components/admin/ui/SectionNav";
import { TotalsActionBar, TotalsCard, type TotalsRow } from "@/components/admin/ui/TotalsSummary";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";
import { StatusControl } from "@/components/admin/ui/StatusControl";
import { ProductSelector } from "./ProductSelector";
import { SearchableEntitySelect } from "./SearchableEntitySelect";
import { FormModal } from "./FormModal";
import { SupplierForm } from "./SupplierForm";
import { QuickProductModal } from "./QuickProductModal";
import { CorrectExchangeRate } from "@/components/admin/purchases/CorrectExchangeRate";
import { formatMoney } from "@/lib/money/money";
import { USD_RATE_REQUIRED_MESSAGE } from "@/lib/purchases/usdRate";
import type { PurchaseDTO } from "@/types/shared/purchase";

interface Props {
    purchase?: PurchaseDTO;
    mode: "create" | "edit";
    // Dólar oficial BNA (venta) del día del comprobante; null si no se pudo obtener
    initialUsdRate?: number | null;
}

type Document = {
    date: string;
    type: string;
    number: string;
    fileUrl: string | undefined;
};

type PurchaseItem = {
    productId: string;
    name?: string;
    sku?: string;
    availableStock?: number;
    quantity: number;
    unitCost: number;
    taxRate: number;
    image?: string;
    // Garantía del proveedor para este ítem ("" = la del proveedor)
    warrantyMonths?: string;
};

type PurchaseFormState = {
    supplierId: string;
    status: string;
    items: PurchaseItem[];
    document: Document;
    notes: string;
    currency: "ARS" | "USD";
    exchangeRate: number;
};

interface SupplierOption {
    id: string;
    name: string;
    taxId?: string;
    contactName?: string;
    email?: string;
    warrantyMonths?: number | null;
    defaultCurrency?: "ARS" | "USD";
}

const PURCHASE_STATUS_META: Record<string, { label: string; color: string }> = {
    draft: { label: "Borrador", color: "text-gray-400 bg-gray-400/10 border-gray-400/20" },
    confirmed: { label: "Confirmada", color: "text-blue-400 bg-blue-400/10 border-blue-400/20" },
    partially_received: { label: "Parcialmente recibida", color: "text-amber-400 bg-amber-400/10 border-amber-400/20" },
    received: { label: "Recibida", color: "text-green-400 bg-green-400/10 border-green-400/20" },
    cancelled: { label: "Cancelada", color: "text-red-400 bg-red-400/10 border-red-400/20" },
};
const getPurchaseStatusMeta = (status: string) =>
    PURCHASE_STATUS_META[status] || { label: status, color: "text-gray-400 bg-gray-400/10 border-gray-400/20" };

export function PurchaseForm({ purchase, mode, initialUsdRate = null }: Props) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [showSupplierModal, setShowSupplierModal] = useState(false);
    const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
    const [loadingSuppliers, setLoadingSuppliers] = useState(true);

    // Carga rápida de productos
    const [showQuickProductModal, setShowQuickProductModal] = useState(false);
    const [quickProductTargetIndex, setQuickProductTargetIndex] = useState<number | null>(null);
    const [quickProductInitialName, setQuickProductInitialName] = useState("");

    const isReadOnly =
        mode === "edit" &&
        (purchase?.status === "received" ||
            purchase?.status === "partially_received" ||
            purchase?.status === "cancelled");

    useEffect(() => {
        fetch("/api/admin/suppliers", {
            credentials: "include",
        })
            .then((res) => res.json())
            .then((data) => {
                setSuppliers(data.suppliers || []);
            })
            .catch(() => {})
            .finally(() => setLoadingSuppliers(false));
    }, []);

    const supplierOptions = useMemo(() => {
        return [...suppliers]
            .sort((a, b) =>
                (a.name || "").localeCompare(b.name || "", "es", {
                    sensitivity: "base",
                }),
            )
            .map((s) => ({
                value: s.id,
                label: s.name || "Proveedor sin nombre",
                badge: s.taxId ? `CUIT: ${s.taxId}` : undefined,
                sublabel: s.contactName || s.email || undefined,
                searchText: `${s.name || ""} ${s.taxId || ""} ${s.contactName || ""} ${s.email || ""}`,
            }));
    }, [suppliers]);

    const [form, setForm] = useState<PurchaseFormState>({
        supplierId: purchase?.supplierId || "",
        status: purchase?.status || "draft",
        currency: purchase?.currency || "ARS",
        exchangeRate: purchase?.exchangeRate || initialUsdRate || 1,
        items:
            purchase?.items?.map((item) => ({
                productId:
                    typeof item.productId === "object" &&
                    item.productId !== null &&
                    "id" in item.productId
                        ? (item.productId as { id?: string }).id || ""
                        : String(item.productId || ""),
                name: item.name,
                quantity: item.quantity,
                unitCost: item.unitCost,
                taxRate: item.taxRate ?? 10.5,
                warrantyMonths: item.warrantyMonths != null ? String(item.warrantyMonths) : "",
            })) || [],

        document: {
            date: purchase?.document?.date
                ? purchase.document.date.split("T")[0]
                : new Date().toISOString().split("T")[0],
            type: purchase?.document?.type || "generic",
            number: purchase?.document?.number || "",
            fileUrl: purchase?.document?.fileUrl || undefined,
        },

        notes: purchase?.notes || "",
    });

    // Sólo afecta cómo se interpreta el costo que se tipea: en la base
    // siempre se guarda el costo unitario sin IVA.
    const [costsIncludeTax, setCostsIncludeTax] = useState(false);

    const getNetUnitCost = (item: PurchaseItem) => {
        const entered = Number(item.unitCost || 0);
        if (!costsIncludeTax) return entered;
        const rate = Number(item.taxRate ?? 10.5);
        // 4 decimales para que subtotal + IVA reconstruya el total cargado
        return Math.round((entered / (1 + rate / 100)) * 10000) / 10000;
    };

    const addItem = () => {
        if (isReadOnly) return;
        setForm((prev) => ({
            ...prev,
            items: [
                ...prev.items,
                { productId: "", quantity: 1, unitCost: 0, taxRate: 10.5 },
            ],
        }));
    };

    // Garantía del proveedor elegido, para mostrarla como opción por defecto de cada ítem
    const selectedSupplierWarranty =
        suppliers.find((s) => s.id === form.supplierId)?.warrantyMonths ?? null;

    const updateItem = (index: number, field: string, value: any) => {
        if (isReadOnly) return;
        setForm((prev) => {
            const items = [...prev.items];
            items[index] = { ...items[index], [field]: value };
            return { ...prev, items };
        });
    };

    const removeItem = (index: number) => {
        if (isReadOnly) return;
        setForm((prev) => ({
            ...prev,
            items: prev.items.filter((_, i) => i !== index),
        }));
    };

    const handleQuickProductCreated = (product: any, costPrice: number) => {
        const newItem: PurchaseItem = {
            productId: product.id,
            name: product.name,
            sku: product.sku || "",
            availableStock: product.availableStock ?? 0,
            quantity: 1,
            unitCost: costPrice || 0,
            taxRate: product.taxRate ?? 10.5,
            image: product.image || "",
        };

        setForm((prev) => {
            if (
                quickProductTargetIndex !== null &&
                prev.items[quickProductTargetIndex] !== undefined
            ) {
                const nextItems = [...prev.items];
                nextItems[quickProductTargetIndex] = {
                    ...nextItems[quickProductTargetIndex],
                    ...newItem,
                    quantity:
                        nextItems[quickProductTargetIndex].quantity || 1,
                };
                return { ...prev, items: nextItems };
            } else {
                return {
                    ...prev,
                    items: [...prev.items, newItem],
                };
            }
        });

        setShowQuickProductModal(false);
        setQuickProductTargetIndex(null);
        setQuickProductInitialName("");
    };

    const formatCurrency = (value: number, curr = form.currency) => formatMoney(value, curr);

    // Dólar BNA del día del comprobante. Se precarga solo, salvo que se haya escrito otro a mano.
    const [bnaUsdRate, setBnaUsdRate] = useState<number | null>(initialUsdRate);
    const [loadingRate, setLoadingRate] = useState(false);
    const rateEdited = useRef((purchase?.currency === "USD" && (purchase.exchangeRate ?? 0) > 1) || false);
    const currencyChosen = useRef(mode === "edit");
    const rateRequest = useRef(0);

    const handleDateChange = async (date: string) => {
        setForm((prev) => ({ ...prev, document: { ...prev.document, date } }));
        // Mientras se escribe el año la fecha pasa por valores como 0002-01-01
        if (!/^20\d{2}-/.test(date)) return;
        const request = ++rateRequest.current;
        setLoadingRate(true);
        const rate: number | null = await fetch(`/api/admin/exchange-rate?date=${date}`)
            .then((res) => (res.ok ? res.json() : { rate: null }))
            .then((data) => data.rate ?? null)
            .catch(() => null);
        // Si mientras tanto se eligió otra fecha, vale la última
        if (request !== rateRequest.current) return;
        setLoadingRate(false);
        setBnaUsdRate(rate);
        if (!rateEdited.current) setForm((prev) => ({ ...prev, exchangeRate: rate ?? 1 }));
    };

    const withCurrency = (prev: PurchaseFormState, currency: "ARS" | "USD"): PurchaseFormState => ({
        ...prev,
        currency,
        // Las compras en pesos se guardan con cotización 1
        exchangeRate: prev.exchangeRate > 1 ? prev.exchangeRate : bnaUsdRate || 1,
    });

    // La compra arranca en la moneda habitual del proveedor, si todavía no se eligió una a mano
    const selectSupplier = (supplierId: string, supplier?: SupplierOption) =>
        setForm((prev) => {
            const next = { ...prev, supplierId };
            return supplier && !currencyChosen.current
                ? withCurrency(next, supplier.defaultCurrency ?? "ARS")
                : next;
        });

    const subtotal =
        Math.round(
            form.items.reduce(
                (acc, item) =>
                    acc + Number(item.quantity || 0) * getNetUnitCost(item),
                0,
            ) * 100,
        ) / 100;

    const tax =
        Math.round(
            form.items.reduce((acc, item) => {
                const lineSubtotal =
                    Number(item.quantity || 0) * getNetUnitCost(item);
                const rate = Number(item.taxRate ?? 10.5);
                return acc + lineSubtotal * (rate / 100);
            }, 0) * 100,
        ) / 100;

    const total = Math.round((subtotal + tax) * 100) / 100;

    const handleChange = (
        e: React.ChangeEvent<
            HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >,
    ) => {
        if (isReadOnly) return;
        const { name, value, type } = e.target;
        setForm((prev) => ({
            ...prev,
            [name]:
                type === "checkbox"
                    ? (e.target as HTMLInputElement).checked
                    : value,
        }));
    };

    const buildPayload = () => ({
        supplierId: form.supplierId,
        status: form.status,
        currency: form.currency,
        exchangeRate: form.currency === "USD" ? Number(form.exchangeRate) : 1,

        items: form.items.map((item) => ({
            productId: item.productId,
            name: item.name || "Producto",
            taxRate: Number(item.taxRate ?? 10.5),
            quantity: Number(item.quantity),
            unitCost: getNetUnitCost(item),
            warrantyMonths: item.warrantyMonths ? Number(item.warrantyMonths) : null,
        })),

        document: form.document,
        notes: form.notes,
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isReadOnly) return;

        setLoading(true);
        setError("");
        setSuccess("");

        try {
            if (!form.supplierId) {
                throw new Error("Debe seleccionar un proveedor");
            }
            if (form.items.length === 0) {
                throw new Error(
                    "Debe agregar al menos un producto a la compra",
                );
            }
            if (form.currency === "USD" && !(form.exchangeRate > 1)) {
                throw new Error(USD_RATE_REQUIRED_MESSAGE);
            }
            for (const it of form.items) {
                if (!it.productId) {
                    throw new Error(
                        "Todos los renglones deben tener un producto seleccionado",
                    );
                }
                if (Number(it.quantity) < 1) {
                    throw new Error("La cantidad debe ser de al menos 1");
                }
            }

            const res = await fetch(
                mode === "edit"
                    ? `/api/admin/purchases/${purchase?.id}`
                    : "/api/admin/purchases",
                {
                    method: mode === "edit" ? "PUT" : "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(buildPayload()),
                    credentials: "include",
                },
            );

            const data = await res.json();
            if (!res.ok)
                throw new Error(
                    data.error || "Error al procesar la solicitud",
                );

            setSuccess(
                mode === "edit"
                    ? "Compra actualizada con éxito"
                    : "Compra creada con éxito",
            );
            if (mode === "create") {
                const targetId = data.data?._id || data.data?.id;
                if (targetId) {
                    router.push(`/admin/purchases/${targetId}`);
                } else {
                    router.push("/admin/purchases");
                }
            } else {
                router.refresh();
            }
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : "Error al guardar");
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (
            !confirm(
                "¿Estás seguro que querés eliminar esta compra? Esta acción no se puede deshacer.",
            )
        )
            return;
        setDeleting(true);
        setError("");
        try {
            const res = await fetch(`/api/admin/purchases/${purchase?.id}`, {
                method: "DELETE",
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Error al eliminar la compra");
            }
            router.push("/admin/purchases");
        } catch (e: unknown) {
            setError(
                e instanceof Error
                    ? e.message
                    : "Error al eliminar la compra",
            );
        } finally {
            setDeleting(false);
        }
    };

    const inputClass =
        "w-full bg-gray-800 text-white text-sm rounded-lg px-3 py-2.5 border border-gray-700 focus:border-brand outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed";
    const labelClass = "text-sm text-gray-400 mb-1 block";

    const totalsRows: TotalsRow[] = [
        { label: `Subtotal (${form.currency})`, value: formatCurrency(subtotal) },
        { label: `IVA (${form.currency})`, value: formatCurrency(tax) },
        ...(form.currency === "USD" && form.exchangeRate > 0
            ? [
                  {
                      label: `En pesos (cambio ${form.exchangeRate})`,
                      value: formatCurrency(total * form.exchangeRate, "ARS"),
                      tone: "muted" as const,
                  },
              ]
            : []),
    ];
    const totalLabel = `Total (${form.currency})`;

    const sections: SectionNavItem[] = [
        { id: "proveedor", label: "Proveedor y comprobante" },
        { id: "productos", label: `Productos${form.items.length ? ` (${form.items.length})` : ""}` },
        { id: "estado", label: mode === "edit" ? "Acciones" : "Estado" },
    ];

    const submitLabel = loading ? "Guardando..." : mode === "edit" ? "Guardar cambios" : "Crear compra";

    return (
        <>
            {isReadOnly && (
                <div className="mb-6 p-4 rounded-xl border border-yellow-500/30 bg-yellow-500/10 text-yellow-200 text-sm flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <strong>Modo sólo lectura:</strong> Esta compra está en
                        estado{" "}
                        <span className="font-semibold uppercase">
                            {purchase?.status}
                        </span>
                        .
                        {purchase?.status === "received"
                            ? " Ya ha sido recibida completamente y no admite modificaciones."
                            : purchase?.status === "partially_received"
                              ? " Ya comenzó el proceso de recepción de inventario y no se pueden editar los productos."
                              : " Se encuentra cancelada."}
                    </div>
                    {purchase?.status === "partially_received" && (
                        <Link
                            href={`/admin/purchases/${purchase.id}/receive`}
                            className="px-3 py-1.5 bg-yellow-500 text-gray-950 font-medium rounded-lg text-xs hover:bg-yellow-400 transition"
                        >
                            Continuar recepción →
                        </Link>
                    )}
                </div>
            )}

            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                {/* Contenido */}
                <div className="min-w-0 flex flex-col gap-6">
                    {mode === "edit" && purchase?.id && (
                        <StatusControl
                            status={form.status}
                            meta={getPurchaseStatusMeta}
                            options={[
                                { value: "draft", label: "Borrador" },
                                { value: "confirmed", label: "Confirmada" },
                                { value: "cancelled", label: "Cancelada" },
                            ]}
                            // Recibida o cancelada: el servidor ya no permite cambios
                            readOnly={form.status === "received" || form.status === "cancelled"}
                            isBlocked={(s) => form.status === "partially_received" && s !== "partially_received"}
                            nextSteps={(s) =>
                                s === "draft"
                                    ? [{ key: "confirmed", status: "confirmed", label: "Confirmar compra" }]
                                    : s === "confirmed" || s === "partially_received"
                                      ? [
                                            {
                                                key: "receive",
                                                label: s === "confirmed" ? "Recepcionar" : "Continuar recepción",
                                                href: `/admin/purchases/${purchase.id}/receive`,
                                            },
                                        ]
                                      : []
                            }
                            confirmFor={(s) =>
                                s === "cancelled"
                                    ? "¿Cancelar la compra? Una compra cancelada ya no se puede editar."
                                    : s === "confirmed"
                                      ? "¿Confirmar la compra? Después se podrá recepcionar la mercadería."
                                      : null
                            }
                            onChange={async (s) => {
                                // Sólo el estado: los demás cambios del formulario se guardan con "Guardar"
                                const res = await fetch(`/api/admin/purchases/${purchase.id}`, {
                                    method: "PUT",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ status: s }),
                                });
                                const data = await res.json().catch(() => ({}));
                                if (!res.ok) throw new Error(data.error || "No se pudo cambiar el estado");
                                setForm((prev) => ({ ...prev, status: s }));
                                router.refresh();
                            }}
                        />
                    )}

                    <SectionNav sections={sections} />

                    <FormSection id="proveedor" title="Proveedor y comprobante">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className={labelClass}>Proveedor</label>
                                <div className="flex gap-2">
                                    <SearchableEntitySelect
                                        className="flex-1"
                                        options={supplierOptions}
                                        value={form.supplierId}
                                        onChange={(val) =>
                                            selectSupplier(val, suppliers.find((s) => s.id === val))
                                        }
                                        disabled={
                                            loadingSuppliers || isReadOnly
                                        }
                                        placeholder={
                                            loadingSuppliers
                                                ? "Cargando proveedores..."
                                                : "Seleccionar proveedor"
                                        }
                                        searchPlaceholder="Buscar por nombre, contacto o CUIT..."
                                        emptyText="No se encontraron proveedores"
                                    />
                                    {!isReadOnly && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setShowSupplierModal(true)
                                            }
                                            title="Crear nuevo proveedor"
                                            className="px-4 py-3 rounded-lg bg-brand text-white text-sm font-medium hover:brightness-110 transition shrink-0"
                                        >
                                            +
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div>
                                <label className={labelClass}>Fecha</label>
                                <input
                                    name="date"
                                    value={form.document.date}
                                    className={inputClass}
                                    disabled={isReadOnly}
                                    onChange={(e) => handleDateChange(e.target.value)}
                                    type="date"
                                />
                            </div>
                            <div>
                                <label className={labelClass}>
                                    Tipo de Comprobante
                                </label>
                                <select
                                    className={inputClass}
                                    value={form.document.type}
                                    disabled={isReadOnly}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            document: {
                                                ...form.document,
                                                type: e.target.value,
                                            },
                                        })
                                    }
                                >
                                    <option value="generic">
                                        Comprobante Genérico (automático)
                                    </option>
                                    <option value="invoice">Factura</option>
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>
                                    Nro de Comprobante{" "}
                                    {form.document.type === "generic" && (
                                        <span className="text-xs text-gray-500 font-normal">
                                            (se autogenera si está vacío)
                                        </span>
                                    )}
                                </label>
                                <input
                                    className={inputClass}
                                    placeholder={
                                        form.document.type === "generic"
                                            ? "Ej: COM-0001 (autogenerado)"
                                            : "Ej: 0001-00001234"
                                    }
                                    value={form.document.number}
                                    disabled={isReadOnly}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            document: {
                                                ...form.document,
                                                number: e.target.value,
                                            },
                                        })
                                    }
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Moneda</label>
                                <select
                                    className={inputClass}
                                    value={form.currency}
                                    disabled={isReadOnly}
                                    onChange={(e) => {
                                        const currency = e.target.value as "ARS" | "USD";
                                        currencyChosen.current = true;
                                        setForm((prev) => withCurrency(prev, currency));
                                    }}
                                >
                                    <option value="ARS">Pesos (ARS)</option>
                                    <option value="USD">Dólares (USD)</option>
                                </select>
                            </div>
                            {form.currency === "USD" && (
                                <div>
                                    <label className={labelClass}>
                                        Cotización USD (tipo de cambio)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={form.exchangeRate}
                                        disabled={isReadOnly}
                                        className={inputClass}
                                        onChange={(e) => {
                                            const exchangeRate = Number(e.target.value);
                                            rateEdited.current = true;
                                            setForm((prev) => ({ ...prev, exchangeRate }));
                                        }}
                                    />
                                    {!isReadOnly && (
                                        <p className="mt-1 text-xs text-gray-500">
                                            {loadingRate
                                                ? "Buscando la cotización de esa fecha..."
                                                : bnaUsdRate
                                                  ? `BNA venta del día del comprobante: ${formatCurrency(bnaUsdRate, "ARS")}`
                                                  : "No se pudo obtener la cotización del BNA: cargala a mano."}
                                            {!loadingRate && bnaUsdRate && form.exchangeRate !== bnaUsdRate && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        rateEdited.current = false;
                                                        setForm((prev) => ({ ...prev, exchangeRate: bnaUsdRate }));
                                                    }}
                                                    className="ml-2 text-brand hover:underline"
                                                >
                                                    Usar
                                                </button>
                                            )}
                                        </p>
                                    )}
                                    {purchase &&
                                        (purchase.status === "received" || purchase.status === "partially_received") && (
                                            <CorrectExchangeRate
                                                purchaseId={purchase.id}
                                                exchangeRate={form.exchangeRate}
                                                suggestedRate={initialUsdRate}
                                                onCorrected={(exchangeRate) =>
                                                    setForm((prev) => ({ ...prev, exchangeRate }))
                                                }
                                            />
                                        )}
                                </div>
                            )}
                        </div>
                    </FormSection>

                    <FormSection
                        id="productos"
                        title="Productos"
                        headerActions={
                            <>
                            {mode === "edit" && purchase?.items && (
                                <span className="text-xs text-gray-400">
                                    {purchase.items.reduce(
                                        (acc, i) => acc + (i.quantity || 0),
                                        0,
                                    )}{" "}
                                    unidades totales
                                </span>
                            )}
                            </>
                        }
                    >
                        {!isReadOnly && (
                            <div className="flex items-center gap-2 mb-4 text-xs">
                                <span className="text-gray-400">
                                    Los costos que ingreso son:
                                </span>
                                <div className="inline-flex rounded-lg border border-gray-700 overflow-hidden">
                                    {[
                                        { value: false, label: "Sin IVA" },
                                        { value: true, label: "Con IVA" },
                                    ].map((opt) => (
                                        <button
                                            key={opt.label}
                                            type="button"
                                            onClick={() =>
                                                setCostsIncludeTax(opt.value)
                                            }
                                            className={`px-3 py-1.5 transition-colors ${
                                                costsIncludeTax === opt.value
                                                    ? "bg-brand text-white font-semibold"
                                                    : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div className="hidden md:grid grid-cols-12 gap-2 mb-2 text-xs font-medium text-gray-400 px-1">
                            <div className="col-span-6">Producto</div>
                            <div className="col-span-2">Cantidad</div>
                            <div className="col-span-2">
                                {form.currency === "USD"
                                    ? "Costo USD"
                                    : "Costo ARS"}
                                {costsIncludeTax ? " c/IVA" : " s/IVA"}
                            </div>
                            <div className="col-span-1 text-center">IVA %</div>
                            {!isReadOnly && (
                                <div className="col-span-1 text-center">
                                    Quitar
                                </div>
                            )}
                        </div>

                        {form.items.map((item, i) => (
                            <div
                                key={i}
                                className="grid grid-cols-12 gap-2 items-center mb-3 max-md:rounded-xl max-md:border max-md:border-gray-800 max-md:p-3"
                            >
                                <div
                                    className={
                                        isReadOnly ? "col-span-12 md:col-span-7" : "col-span-12 md:col-span-6"
                                    }
                                >
                                    {isReadOnly ? (
                                        <div className="bg-gray-800/60 border border-gray-700/60 rounded-lg px-3 py-2 text-sm text-gray-200">
                                            {item.name || "Producto"}
                                        </div>
                                    ) : (
                                        <ProductSelector
                                            statusAll
                                            excludeBundles
                                            onQuickCreate={(searchedName) => {
                                                setQuickProductInitialName(
                                                    searchedName,
                                                );
                                                setQuickProductTargetIndex(i);
                                                setShowQuickProductModal(true);
                                            }}
                                            value={
                                                item.productId
                                                    ? {
                                                          id: item.productId,
                                                          name: item.name || "",
                                                          sku: item.sku,
                                                          availableStock:
                                                              item.availableStock,
                                                          regularPrice:
                                                              item.unitCost,
                                                          taxRate: item.taxRate,
                                                          image:
                                                              item.image || "",
                                                      }
                                                    : null
                                            }
                                            onChange={(product) => {
                                                updateItem(
                                                    i,
                                                    "productId",
                                                    product?.id || "",
                                                );
                                                updateItem(
                                                    i,
                                                    "name",
                                                    product?.name || "",
                                                );
                                                updateItem(
                                                    i,
                                                    "sku",
                                                    product?.sku || "",
                                                );
                                                updateItem(
                                                    i,
                                                    "availableStock",
                                                    product?.availableStock,
                                                );
                                                updateItem(
                                                    i,
                                                    "image",
                                                    product?.image || "",
                                                );
                                                updateItem(
                                                    i,
                                                    "taxRate",
                                                    product?.taxRate ?? 10.5,
                                                );
                                            }}
                                        />
                                    )}
                                    {item.productId && (
                                        <label className="mt-1 flex items-center gap-2 text-[11px] text-gray-500">
                                            Garantía del proveedor
                                            <select
                                                value={item.warrantyMonths ?? ""}
                                                disabled={isReadOnly}
                                                onChange={(e) => updateItem(i, "warrantyMonths", e.target.value)}
                                                className="rounded-md border border-gray-700 bg-gray-900 px-1.5 py-0.5 text-[11px] text-gray-300"
                                            >
                                                <option value="">
                                                    {selectedSupplierWarranty != null
                                                        ? `La del proveedor (${selectedSupplierWarranty} meses)`
                                                        : "La del proveedor"}
                                                </option>
                                                {[3, 6, 12, 18, 24, 36].map((m) => (
                                                    <option key={m} value={m}>
                                                        {m} meses
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    )}
                                </div>

                                <div className="col-span-4 md:col-span-2">
                                    <span className="md:hidden mb-1 block text-[11px] text-gray-500">Cantidad</span>
                                    <input
                                        type="number"
                                        min="1"
                                        disabled={isReadOnly}
                                        value={item.quantity}
                                        onChange={(e) =>
                                            updateItem(
                                                i,
                                                "quantity",
                                                e.target.value,
                                            )
                                        }
                                        className={inputClass}
                                    />
                                </div>

                                <div className="col-span-4 md:col-span-2">
                                    <span className="md:hidden mb-1 block text-[11px] text-gray-500">Costo</span>
                                    <input
                                        min="0"
                                        type="number"
                                        disabled={isReadOnly}
                                        value={item.unitCost}
                                        onChange={(e) =>
                                            updateItem(
                                                i,
                                                "unitCost",
                                                e.target.value,
                                            )
                                        }
                                        className={inputClass}
                                        step="0.01"
                                    />
                                    {costsIncludeTax &&
                                        Number(item.unitCost) > 0 && (
                                            <div className="text-[11px] text-gray-500 mt-0.5 font-mono">
                                                s/IVA:{" "}
                                                {formatCurrency(
                                                    getNetUnitCost(item),
                                                )}
                                            </div>
                                        )}
                                </div>

                                <div className="col-span-2 md:col-span-1 text-center">
                                    <span className="md:hidden mb-1 block text-[11px] text-gray-500">IVA %</span>
                                    <span className="text-xs text-gray-400 font-mono">
                                        {item.taxRate}%
                                    </span>
                                </div>

                                {!isReadOnly && (
                                    <div className="col-span-2 md:col-span-1 flex justify-center">
                                        <button
                                            type="button"
                                            onClick={() => removeItem(i)}
                                            className="w-8 h-8 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors flex items-center justify-center text-sm"
                                            title="Quitar producto"
                                        >
                                            ✕
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))}

                        {!isReadOnly && (
                            <div className="mt-3 flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={addItem}
                                    className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-sm text-gray-200 rounded-lg transition-colors border border-gray-700 flex items-center gap-2"
                                >
                                    <span>+</span>
                                    <span>Agregar producto</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setQuickProductInitialName("");
                                        setQuickProductTargetIndex(null);
                                        setShowQuickProductModal(true);
                                    }}
                                    className="px-4 py-2 bg-yellow-500/10 hover:bg-yellow-500/20 text-sm text-yellow-300 rounded-lg transition-colors border border-yellow-500/30 flex items-center gap-2"
                                    title="Crear un producto básico y seleccionarlo automáticamente"
                                >
                                    <span>⚡</span>
                                    <span>Carga rápida</span>
                                </button>
                            </div>
                        )}
                    </FormSection>
                </div>

                {/* Totales y estado: columna derecha pegada en escritorio; al final en el celular */}
                <aside className="min-w-0">
                    <div className="flex flex-col gap-4 lg:sticky lg:top-6">
                        <div className={isReadOnly ? "" : "hidden lg:block"}>
                            <TotalsCard title="Totales de la compra" rows={totalsRows} totalLabel={totalLabel} total={formatCurrency(total)} />
                        </div>

                        <section id="estado" className={`${cardClass} scroll-mt-32 md:scroll-mt-24 p-4 sm:p-6`}>
                            <h2 className="mb-4 text-base font-bold text-white">
                                {mode === "edit" ? "Acciones" : "Estado y acciones"}
                            </h2>
                            <div className="flex flex-col gap-4">
                            {/* Al editar, el estado se cambia con el control de arriba */}
                            {mode === "create" && (
                            <div>
                                <label className={labelClass}>Estado</label>
                                {isReadOnly ? (
                                    <div className="px-4 py-3 bg-gray-800 text-white text-sm rounded-lg border border-gray-700 capitalize">
                                        {form.status === "partially_received"
                                            ? "Parcialmente recibida"
                                            : form.status === "received"
                                              ? "Recibida"
                                              : form.status === "cancelled"
                                                ? "Cancelada"
                                                : form.status}
                                    </div>
                                ) : (
                                    <select
                                        name="status"
                                        value={form.status}
                                        onChange={handleChange}
                                        className={inputClass}
                                    >
                                        <option value="draft">Borrador</option>
                                        <option value="confirmed">
                                            Confirmada
                                        </option>
                                    </select>
                                )}
                            </div>
                            )}

                            {error && (
                                <p className="text-sm text-red-400 bg-red-500/10 p-3 rounded-lg border border-red-500/20">
                                    {error}
                                </p>
                            )}
                            {success && (
                                <p className="text-sm text-green-400 bg-green-500/10 p-3 rounded-lg border border-green-500/20">
                                    {success}
                                </p>
                            )}

                                {!isReadOnly && (
                                    <button
                                        type="submit"
                                        disabled={loading}
                                        className={`${buttonClass.primary} hidden w-full py-3 lg:flex`}
                                    >
                                        {submitLabel}
                                    </button>
                                )}

                            {mode === "edit" &&
                                (purchase?.status === "draft" ||
                                    purchase?.status === "cancelled") && (
                                    <button
                                        type="button"
                                        onClick={handleDelete}
                                        disabled={deleting}
                                        className="w-full py-2.5 rounded-xl text-red-400 text-sm font-medium border border-red-400/20 hover:bg-red-400/10 disabled:opacity-50 transition-all"
                                    >
                                        {deleting
                                            ? "Eliminando..."
                                            : "Eliminar compra"}
                                    </button>
                                )}
                            </div>
                        </section>
                    </div>
                </aside>

                {/* Celular y tablet: total y "Guardar" siempre a mano */}
                {!isReadOnly && (
                    <TotalsActionBar
                        className="lg:hidden"
                        rows={totalsRows}
                        totalLabel={totalLabel}
                        total={formatCurrency(total)}
                        message={error ? <span className="text-red-400">{error}</span> : null}
                    >
                        <button type="submit" disabled={loading} className={buttonClass.primary}>
                            {submitLabel}
                        </button>
                    </TotalsActionBar>
                )}
            </form>

            {showSupplierModal && (
                <FormModal title="Nuevo Proveedor">
                    <SupplierForm
                        onCancel={() => setShowSupplierModal(false)}
                        onSuccess={(created) => {
                            if (created?.id) {
                                setSuppliers((prev) => [...prev, created]);
                                selectSupplier(created.id, created);
                            }
                            setShowSupplierModal(false);
                        }}
                        mode="create"
                        modal
                    />
                </FormModal>
            )}

            <QuickProductModal
                isOpen={showQuickProductModal}
                initialName={quickProductInitialName}
                currency={form.currency}
                exchangeRate={form.exchangeRate}
                costsIncludeTax={costsIncludeTax}
                onClose={() => {
                    setShowQuickProductModal(false);
                    setQuickProductTargetIndex(null);
                    setQuickProductInitialName("");
                }}
                onSuccess={handleQuickProductCreated}
            />
        </>
    );
}
