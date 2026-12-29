"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ProductSelector, type ProductOption } from "@/components/admin/ProductSelector";
import { SearchableEntitySelect } from "@/components/admin/SearchableEntitySelect";
import { FormModal } from "@/components/admin/FormModal";
import { CustomerForm } from "@/components/admin/CustomerForm";
import { DistributorProductSelectorModal } from "./DistributorProductSelectorModal";
import { ConvertQuoteDialog } from "./ConvertQuoteDialog";
import { CustomPcQuoteItem } from "./CustomPcQuoteItem";
import { QuoteLineCost } from "./QuoteLineCost";
import { FormSection } from "@/components/admin/ui/FormSection";
import { SectionNav, type SectionNavItem } from "@/components/admin/ui/SectionNav";
import { TotalsActionBar, TotalsCard, type TotalsRow } from "@/components/admin/ui/TotalsSummary";
import { buttonClass, cardClass } from "@/components/admin/ui/styles";
import { StatusControl } from "@/components/admin/ui/StatusControl";
import { QUOTE_MANUAL_STATUSES, getNextQuoteStatus, getQuoteStatusMeta } from "./quoteStatusMeta";
import type {
    QuoteComponentDTO,
    QuoteDTO,
    QuoteItemDTO,
    QuoteCustomerSnapshot,
} from "@/types/shared/quote";
import {
    acknowledgeQuoteItemAlerts,
    getCustomPcComponentAlerts,
    getQuoteItemPriceAlerts,
    resolveCustomPcComponentAlert,
    isQuoteOpen,
    refreshQuoteItemCost,
    type QuoteItemPriceAlert,
    type QuotePriceContext,
} from "@/lib/quotes/priceAlerts";
import { formatMoney as formatCurrency, fromArs } from "@/lib/money/money";
import { convertQuoteItems } from "@/lib/quotes/currency";
import { QUOTE_RATE_REQUIRED_MESSAGE } from "@/lib/validators/quoteCurrencySchema";
import {
    applyDefaultCosts,
    formatMargin,
    getInternalProductIds,
    marginOnCost,
    quoteLineMargin,
    type QuoteCostOption,
} from "@/lib/quotes/costOptions";

interface Props {
    quote?: QuoteDTO;
    mode: "create" | "edit";
    // Precios y cotización actuales para avisar cambios en ítems en dólares
    priceContext?: QuotePriceContext;
    // Dólar oficial BNA (venta) de hoy; null si no se pudo obtener
    bnaUsdRate?: number | null;
}

const formatUsd = (n: number) =>
    `USD ${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatArs = (n: number) => `$${Math.round(n).toLocaleString("es-AR")}`;
const formatChange = (change: number) =>
    `${change > 0 ? "+" : ""}${(change * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;

function describeAlert(alert: QuoteItemPriceAlert): string {
    return alert.type === "cost"
        ? `El costo del distribuidor cambió: ${formatUsd(alert.previous)} → ${formatUsd(alert.current)} (${formatChange(alert.change)})`
        : `El dólar subió: ${formatArs(alert.previous)} → ${formatArs(alert.current)} (${formatChange(alert.change)})`;
}

const DISTRIBUTOR_BADGE: Record<string, string> = {
    elit: "bg-blue-500/20 text-blue-300 border-blue-500/30",
    newbytes: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    invid: "bg-purple-500/20 text-purple-300 border-purple-500/30",
    air: "bg-orange-500/20 text-orange-300 border-orange-500/30",
    pcmodd: "bg-pink-500/20 text-pink-300 border-pink-500/30",
};

export function QuoteForm({ quote, mode, priceContext, bnaUsdRate = null }: Props) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [converting, setConverting] = useState(false);
    const [showConvertDialog, setShowConvertDialog] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Clientes
    const [showCustomerModal, setShowCustomerModal] = useState(false);
    const [customers, setCustomers] = useState<any[]>([]);
    const [loadingCustomers, setLoadingCustomers] = useState(true);

    // Modal de distribuidores
    const [showDistributorModal, setShowDistributorModal] = useState(false);
    // Índice de la PC Armada a la que se suma el componente (null = ítem suelto)
    const [distributorTarget, setDistributorTarget] = useState<number | null>(null);

    // Estado del selector inline de producto interno
    const [showInternalSelector, setShowInternalSelector] = useState(false);

    // Costos posibles de los productos propios (stock y distribuidores vinculados), por producto
    const [costOptions, setCostOptions] = useState<Record<string, QuoteCostOption[]>>({});
    const requestedCostIds = useRef(new Set<string>());

    useEffect(() => {
        fetch("/api/admin/customers", { credentials: "include" })
            .then((res) => res.json())
            .then((data) => {
                setCustomers(data.customers || []);
            })
            .catch(() => {})
            .finally(() => setLoadingCustomers(false));
    }, []);

    const customerOptions = useMemo(() => {
        return [...customers]
            .sort((a, b) => {
                const nameA = `${a.firstName || ""} ${a.lastName || ""}`.trim();
                const nameB = `${b.firstName || ""} ${b.lastName || ""}`.trim();
                return nameA.localeCompare(nameB, "es", { sensitivity: "base" });
            })
            .map((c) => {
                const fullName =
                    `${c.firstName || ""} ${c.lastName || ""}`.trim() ||
                    "Cliente sin nombre";
                const docNumber = c.document?.number || "";
                const docType = c.document?.documentType || "DOC";
                return {
                    value: c.id,
                    label: fullName,
                    badge: docNumber ? `${docType}: ${docNumber}` : undefined,
                    sublabel: c.email || c.billing?.phone || undefined,
                    searchText: `${fullName} ${docNumber} ${c.email || ""}`,
                };
            });
    }, [customers]);

    // Helpers de fechas
    const getDefaultExpirationDate = (daysAhead = 15) => {
        const d = new Date();
        d.setDate(d.getDate() + daysAhead);
        return d.toISOString().split("T")[0];
    };

    const [form, setForm] = useState({
        customerId: quote?.customerId || "",
        customer: quote?.customer || {
            name: "",
            email: "",
            phone: "",
            documentType: "DNI",
            documentNumber: "",
            ivaCondition: "Consumidor Final",
            address: { street: "", number: "", city: "", state: "", zip: "" },
        },
        date: quote?.date
            ? quote.date.split("T")[0]
            : new Date().toISOString().split("T")[0],
        expirationDate: quote?.expirationDate
            ? quote.expirationDate.split("T")[0]
            : getDefaultExpirationDate(15),
        status: quote?.status || "draft",
        currency: quote?.currency || "ARS",
        exchangeRate: quote?.currency === "USD" ? quote.exchangeRate || 1 : bnaUsdRate || 1,
        items: (quote?.items || []) as QuoteItemDTO[],
        notes: quote?.notes || "",
        terms:
            quote?.terms ||
            "Presupuesto válido hasta la fecha de vencimiento. Precios sujetos a modificación sin previo aviso en caso de variación cambiaria.",
    });

    // Sincronizar snapshot cuando se selecciona un cliente existente
    const handleSelectCustomer = (customerId: string) => {
        const found = customers.find((c) => c.id === customerId);
        if (found) {
            const fullName = `${found.firstName || ""} ${found.lastName || ""}`.trim();
            setForm((prev) => ({
                ...prev,
                customerId,
                customer: {
                    id: found.id,
                    name: fullName || found.username || "Cliente",
                    email: found.email || "",
                    phone: found.billing?.phone || "",
                    documentType: found.document?.documentType || "DNI",
                    documentNumber: found.document?.number || "",
                    ivaCondition: found.billing?.ivaCondition || "Consumidor Final",
                    address: {
                        street: found.billing?.address_1 || "",
                        number: "",
                        city: found.billing?.city || "",
                        state: found.billing?.state || "",
                        zip: found.billing?.postcode || "",
                    },
                },
            }));
        } else {
            setForm((prev) => ({ ...prev, customerId }));
        }
    };

    // Cálculos de totales (Precio ingresado CON IVA incluido)
    const { subtotal, ivaTotal, total } = useMemo(() => {
        let sub = 0;
        let iva = 0;
        let tot = 0;
        form.items.forEach((it) => {
            const qty = Math.max(1, Number(it.quantity) || 1);
            const unit = Math.max(0, Number(it.unitPrice) || 0);
            const disc = Math.max(0, Number(it.discount) || 0);
            const tax = Number(it.taxRate) ?? 10.5;

            const lineGross = Math.max(0, unit * qty - disc);
            const lineNet = tax > 0 ? lineGross / (1 + tax / 100) : lineGross;
            const lineTax = lineGross - lineNet;

            sub += lineNet;
            iva += lineTax;
            tot += lineGross;
        });

        return {
            subtotal: Math.round(sub * 100) / 100,
            ivaTotal: Math.round(iva * 100) / 100,
            total: Math.round(tot * 100) / 100,
        };
    }, [form.items]);

    // Pide los costos de los productos propios nuevos del presupuesto
    const internalIdsKey = getInternalProductIds(form.items).join(",");
    useEffect(() => {
        const missing = internalIdsKey
            .split(",")
            .filter((id) => id && !requestedCostIds.current.has(id));
        if (missing.length === 0) return;
        missing.forEach((id) => requestedCostIds.current.add(id));
        fetch(`/api/admin/quotes/cost-options?ids=${missing.join(",")}`, { credentials: "include" })
            .then((res) => (res.ok ? res.json() : { options: {} }))
            .then((data: { options?: Record<string, QuoteCostOption[]> }) => {
                const fetched: Record<string, QuoteCostOption[]> = {};
                for (const id of missing) fetched[id] = data.options?.[id] ?? [];
                setCostOptions((prev) => ({ ...prev, ...fetched }));
                // Los productos propios sin costo toman el sugerido (stock propio o el distribuidor más barato)
                setForm((prev) => {
                    const items = applyDefaultCosts(prev.items, fetched);
                    return items === prev.items ? prev : { ...prev, items };
                });
            })
            .catch(() => {
                setCostOptions((prev) => {
                    const next = { ...prev };
                    for (const id of missing) next[id] ??= [];
                    return next;
                });
            });
    }, [internalIdsKey]);

    // Los presupuestos en dólares se comparan con el costo (en pesos) a su cotización
    const priceRate = form.currency === "USD" && form.exchangeRate > 1 ? form.exchangeRate : 1;

    // En dólares hace falta la cotización para sumar productos: sus precios están en pesos
    const canAddProducts = () => {
        if (form.currency !== "USD" || form.exchangeRate > 1) return true;
        setError(QUOTE_RATE_REQUIRED_MESSAGE);
        return false;
    };

    // Última conversión de moneda, para poder deshacerla si los precios ya estaban en esa moneda
    const [conversion, setConversion] = useState<{ before: QuoteItemDTO[]; after: QuoteItemDTO[] } | null>(null);

    const changeCurrency = (currency: "ARS" | "USD") => {
        if (currency === form.currency) return;
        setError("");
        const rate = form.exchangeRate > 1 ? form.exchangeRate : bnaUsdRate;
        if (!rate) {
            setError("No se pudo obtener la cotización del BNA: probá de nuevo en unos minutos");
            return;
        }
        const after = convertQuoteItems(form.items, form.currency, currency, rate);
        setConversion(form.items.length > 0 ? { before: form.items, after } : null);
        setForm((prev) => ({ ...prev, currency, exchangeRate: rate, items: after }));
    };

    // Costo y margen de todo el presupuesto (sólo líneas con costo)
    const costSummary = useMemo(() => {
        let cost = 0;
        let charged = 0;
        let withoutCost = 0;
        for (const item of form.items) {
            const qty = Math.max(1, Number(item.quantity) || 1);
            const unitCost = item.isCustomPc
                ? (item.components ?? []).reduce(
                      (acc, c) => acc + (Number(c.costPrice) || 0) * (Number(c.quantity) || 1),
                      0,
                  )
                : Number(item.costPrice) || 0;
            if (unitCost <= 0) {
                withoutCost++;
                continue;
            }
            cost += unitCost * qty;
            charged += (Number(item.subtotal) || 0) * priceRate;
        }
        return { cost, margin: marginOnCost(charged, cost), withoutCost };
    }, [form.items, priceRate]);

    const updateItemCost = (index: number, cost: { costPrice: number; costSource?: string }) => {
        setForm((prev) => {
            const items = [...prev.items];
            items[index] = { ...items[index], ...cost };
            return { ...prev, items };
        });
    };

    // Items handlers
    const withSubtotal = (item: QuoteItemDTO): QuoteItemDTO => {
        const qty = Math.max(1, Number(item.quantity) || 1);
        const unit = Math.max(0, Number(item.unitPrice) || 0);
        const disc = Math.max(0, Number(item.discount) || 0);
        return { ...item, subtotal: Math.max(0, unit * qty - disc) };
    };

    const updateItem = (index: number, field: keyof QuoteItemDTO, value: any) => {
        setForm((prev) => {
            const items = [...prev.items];
            items[index] = withSubtotal({ ...items[index], [field]: value });
            return { ...prev, items };
        });
    };

    const replaceItem = (index: number, item: QuoteItemDTO) => {
        setForm((prev) => {
            const items = [...prev.items];
            // Un componente propio de un producto con costos ya consultados toma el sugerido al sumarse
            items[index] = withSubtotal(applyDefaultCosts([item], costOptions)[0]);
            return { ...prev, items };
        });
    };

    const resolveComponentAlert = (
        index: number,
        componentIndex: number,
        action: "refresh" | "ignore",
    ) => {
        if (!priceContext) return;
        setForm((prev) => {
            const items = [...prev.items];
            items[index] = resolveCustomPcComponentAlert(
                items[index],
                componentIndex,
                action,
                priceContext,
                prev.currency,
            );
            return { ...prev, items };
        });
    };

    const addCustomPcItem = () => {
        const newItem: QuoteItemDTO = {
            origin: "manual",
            isCustomPc: true,
            components: [],
            name: "PC Armada",
            sku: "",
            quantity: 1,
            unitPrice: 0,
            taxRate: 10.5,
            discount: 0,
            subtotal: 0,
        };
        setForm((prev) => ({ ...prev, items: [...prev.items, newItem] }));
    };

    // El modal de mayoristas agrega una línea suelta (null) o un componente a la PC indicada
    const openDistributorModal = (customPcIndex: number | null) => {
        if (!canAddProducts()) return;
        setDistributorTarget(customPcIndex);
        setShowDistributorModal(true);
    };

    // Acciones sobre una alerta de precio: se aplican al guardar el presupuesto
    const resolveItemAlert = (index: number, action: "refresh" | "ignore") => {
        if (!priceContext) return;
        setForm((prev) => {
            const items = [...prev.items];
            items[index] =
                action === "refresh"
                    ? refreshQuoteItemCost(items[index], priceContext, prev.currency)
                    : acknowledgeQuoteItemAlerts(items[index], priceContext);
            return { ...prev, items };
        });
    };

    const removeItem = (index: number) => {
        setForm((prev) => ({
            ...prev,
            items: prev.items.filter((_, i) => i !== index),
        }));
    };

    const addInternalProduct = (prod: ProductOption) => {
        if (!canAddProducts()) return;
        const unit = fromArs(
            prod.effectivePrice ?? prod.salePrice ?? prod.regularPrice ?? 0,
            form.currency,
            form.exchangeRate,
        );
        const newItem: QuoteItemDTO = {
            origin: "internal",
            productId: prod.id,
            name: prod.name,
            sku: prod.sku || "",
            image: prod.image || undefined,
            quantity: 1,
            costPrice: 0,
            unitPrice: unit,
            taxRate: prod.taxRate ?? 10.5,
            discount: 0,
            subtotal: unit,
        };

        setForm((prev) => ({
            ...prev,
            items: [...prev.items, ...applyDefaultCosts([newItem], costOptions)],
        }));
        setShowInternalSelector(false);
    };

    const addDistributorItem = (distItem: {
        name: string;
        sku: string;
        image?: string;
        distributor: string;
        distributorSku: string;
        costPrice: number;
        unitPrice: number;
        quantity: number;
        taxRate: number;
        costPriceUsd?: number;
        costExchangeRate?: number;
    }) => {
        // El modal trabaja en pesos
        const unitPrice = fromArs(distItem.unitPrice, form.currency, form.exchangeRate);
        if (distributorTarget !== null) {
            const component: QuoteComponentDTO = {
                origin: "distributor",
                name: distItem.name,
                sku: distItem.sku,
                image: distItem.image,
                distributor: distItem.distributor,
                distributorSku: distItem.distributorSku,
                costPrice: distItem.costPrice,
                costPriceUsd: distItem.costPriceUsd,
                costExchangeRate: distItem.costExchangeRate,
                unitPrice,
                quantity: distItem.quantity,
                taxRate: distItem.taxRate,
            };
            const target = distributorTarget;
            setForm((prev) => {
                const items = [...prev.items];
                const pc = items[target];
                if (!pc?.isCustomPc) return prev;
                items[target] = { ...pc, components: [...(pc.components || []), component] };
                return { ...prev, items };
            });
            return;
        }

        const newItem: QuoteItemDTO = {
            origin: "distributor",
            name: distItem.name,
            sku: distItem.sku,
            image: distItem.image,
            distributor: distItem.distributor,
            distributorSku: distItem.distributorSku,
            costPrice: distItem.costPrice,
            costPriceUsd: distItem.costPriceUsd,
            costExchangeRate: distItem.costExchangeRate,
            unitPrice,
            quantity: distItem.quantity,
            taxRate: distItem.taxRate,
            discount: 0,
            subtotal: unitPrice * distItem.quantity,
        };

        setForm((prev) => ({
            ...prev,
            items: [...prev.items, newItem],
        }));
    };

    const addManualItem = () => {
        const newItem: QuoteItemDTO = {
            origin: "manual",
            name: "",
            sku: "",
            quantity: 1,
            unitPrice: 0,
            taxRate: 10.5,
            discount: 0,
            subtotal: 0,
        };

        setForm((prev) => ({
            ...prev,
            items: [...prev.items, newItem],
        }));
    };

    // Submit handler
    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setError("");
        setSuccess("");

        if (!form.customer.name.trim()) {
            setError("Debes indicar el nombre del cliente");
            return;
        }

        if (form.items.length === 0) {
            setError("Debes agregar al menos un ítem al presupuesto");
            return;
        }

        if (form.currency === "USD" && !(form.exchangeRate > 1)) {
            setError(QUOTE_RATE_REQUIRED_MESSAGE);
            return;
        }

        for (const it of form.items) {
            if (!it.name.trim()) {
                setError("Todos los ítems deben tener un nombre o descripción");
                return;
            }
            if (it.isCustomPc) {
                if (!it.components?.length) {
                    setError(`La PC Armada "${it.name}" debe tener al menos un componente`);
                    return;
                }
                if (it.components.some((c) => !c.name.trim())) {
                    setError(`Todos los componentes de "${it.name}" deben tener nombre`);
                    return;
                }
            }
        }

        setLoading(true);

        try {
            const url = mode === "edit" ? `/api/admin/quotes/${quote?.id}` : "/api/admin/quotes";
            const method = mode === "edit" ? "PUT" : "POST";

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...form, exchangeRate: form.currency === "USD" ? form.exchangeRate : 1 }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Error al guardar presupuesto");
            }

            setSuccess("Presupuesto guardado con éxito");
            if (mode === "create" && data.quote?.id) {
                router.push(`/admin/quotes/${data.quote.id}`);
            } else {
                router.refresh();
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Error al guardar");
        } finally {
            setLoading(false);
        }
    }

    // Convertir a Orden
    async function handleConvert(exchangeRate?: number) {
        if (!quote?.id) return;
        // En dólares se elige la cotización con la que pasa a pesos
        if (quote.currency === "USD" && !exchangeRate) {
            setShowConvertDialog(true);
            return;
        }
        if (quote.currency !== "USD" && !confirm("¿Deseas convertir este presupuesto en una Orden de venta? Se creará una orden con estos datos y productos.")) {
            return;
        }

        setConverting(true);
        setError("");

        try {
            const res = await fetch(`/api/admin/quotes/${quote.id}/convert`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ exchangeRate }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Error al convertir presupuesto");
            }

            router.push(`/admin/orders/${data.orderId}`);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Error al convertir");
        } finally {
            setShowConvertDialog(false);
            setConverting(false);
        }
    }

    // Eliminar
    async function handleDelete() {
        if (!quote?.id) return;
        if (!confirm("¿Estás seguro de que deseas eliminar este presupuesto? Esta acción no se puede deshacer.")) {
            return;
        }

        setDeleting(true);
        try {
            const res = await fetch(`/api/admin/quotes/${quote.id}`, {
                method: "DELETE",
            });
            if (!res.ok) throw new Error("Error al eliminar");
            router.push("/admin/quotes");
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Error al eliminar");
        } finally {
            setDeleting(false);
        }
    }

    const inputClass =
        "w-full bg-gray-800 text-white text-sm rounded-lg px-3 py-2.5 border border-gray-700 focus:border-brand outline-none transition-colors";
    const labelClass = "text-sm text-gray-400 mb-1 block";

    const isExpired = new Date(form.expirationDate).getTime() < Date.now();

    const formatMoney = (n: number) => formatCurrency(n, form.currency);
    const priceSymbol = form.currency === "USD" ? "US$" : "$";
    const totalsRows: TotalsRow[] = [
        { label: "Subtotal neto (sin IVA)", value: formatMoney(subtotal) },
        { label: "IVA discriminado", value: formatMoney(ivaTotal) },
        ...(form.currency === "USD" && form.exchangeRate > 1
            ? [{ label: "Aprox. en pesos", value: formatCurrency(total * form.exchangeRate), tone: "muted" as const }]
            : []),
    ];
    if (costSummary.cost > 0) {
        totalsRows.push(
            {
                label: `Costo${costSummary.withoutCost > 0 ? ` (${costSummary.withoutCost} sin costo)` : ""}`,
                value: formatArs(costSummary.cost),
                tone: "muted",
            },
            ...(costSummary.margin !== null
                ? [
                      {
                          label: "Margen",
                          value: formatMargin(costSummary.margin),
                          tone: costSummary.margin >= 0 ? ("success" as const) : ("danger" as const),
                      },
                  ]
                : []),
        );
    }
    const totalLabel = `Total (${form.currency})`;

    const sections: SectionNavItem[] = [
        { id: "cliente", label: "Cliente" },
        { id: "items", label: `Ítems${form.items.length ? ` (${form.items.length})` : ""}` },
        { id: "condiciones", label: "Condiciones y vigencia" },
        { id: "acciones", label: "Acciones", hidden: !(mode === "edit" && quote?.id) },
    ];

    const submitLabel = loading ? "Guardando..." : mode === "edit" ? "Guardar cambios" : "Crear presupuesto";

    return (
        <>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                {/* Contenido */}
                <div className="min-w-0 flex flex-col gap-6">
                    {mode === "edit" && quote?.id && (
                        <StatusControl
                            status={form.status}
                            meta={getQuoteStatusMeta}
                            options={QUOTE_MANUAL_STATUSES}
                            readOnly={form.status === "converted"}
                            nextSteps={(s) => {
                                const next = getNextQuoteStatus(s);
                                if (next === "convert")
                                    return [
                                        {
                                            key: "convert",
                                            label: converting ? "Convirtiendo..." : "Convertir a venta",
                                            onClick: () => handleConvert(),
                                            disabled: converting,
                                        },
                                    ];
                                if (next)
                                    return [
                                        {
                                            key: next,
                                            status: next,
                                            label: next === "sent" ? "Marcar como enviado" : "Marcar como aceptado",
                                        },
                                    ];
                                return [];
                            }}
                            confirmFor={(s) =>
                                s === "rejected" ? "¿Marcar el presupuesto como rechazado?" : null
                            }
                            onChange={async (s) => {
                                // Sólo el estado: los demás cambios del formulario se guardan con "Guardar"
                                const res = await fetch(`/api/admin/quotes/${quote.id}`, {
                                    method: "PUT",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ status: s }),
                                });
                                const data = await res.json().catch(() => ({}));
                                if (!res.ok) throw new Error(data.error || "No se pudo cambiar el estado");
                                setForm((prev) => ({ ...prev, status: s as typeof prev.status }));
                                router.refresh();
                            }}
                            notice={
                                form.status === "converted" && quote.orderId ? (
                                    <Link
                                        href={`/admin/orders/${quote.orderId}`}
                                        className="mt-3 inline-block text-sm text-emerald-400 hover:underline"
                                    >
                                        Ver la venta generada →
                                    </Link>
                                ) : null
                            }
                        />
                    )}

                    <SectionNav sections={sections} />

                    <FormSection
                        id="cliente"
                        title="Cliente"
                        headerActions={
                            form.customerId && (
                                <span className="text-xs text-brand font-medium">Cliente vinculado del sistema</span>
                            )
                        }
                    >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="md:col-span-2">
                                <label className={labelClass}>Seleccionar cliente registrado</label>
                                <div className="flex gap-2">
                                    <SearchableEntitySelect
                                        className="flex-1"
                                        options={customerOptions}
                                        value={form.customerId}
                                        onChange={handleSelectCustomer}
                                        disabled={loadingCustomers}
                                        placeholder={
                                            loadingCustomers
                                                ? "Cargando clientes..."
                                                : "Buscar por nombre, apellido, DNI/CUIT o email..."
                                        }
                                        searchPlaceholder="Escribí para buscar cliente..."
                                        emptyText="No se encontraron clientes"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowCustomerModal(true)}
                                        title="Crear nuevo cliente"
                                        className="px-4 py-3 rounded-lg bg-brand text-white text-sm font-medium hover:brightness-110 transition shrink-0"
                                    >
                                        + Nuevo
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className={labelClass}>Nombre / Razón Social *</label>
                                <input
                                    type="text"
                                    required
                                    value={form.customer.name}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            customer: { ...prev.customer, name: e.target.value },
                                        }))
                                    }
                                    className={inputClass}
                                    placeholder="Nombre completo o Empresa"
                                />
                            </div>

                            <div>
                                <label className={labelClass}>Email</label>
                                <input
                                    type="email"
                                    value={form.customer.email || ""}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            customer: { ...prev.customer, email: e.target.value },
                                        }))
                                    }
                                    className={inputClass}
                                    placeholder="correo@ejemplo.com"
                                />
                            </div>

                            <div>
                                <label className={labelClass}>Teléfono / WhatsApp</label>
                                <input
                                    type="text"
                                    value={form.customer.phone || ""}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            customer: { ...prev.customer, phone: e.target.value },
                                        }))
                                    }
                                    className={inputClass}
                                    placeholder="Ej: +54 9 341..."
                                />
                            </div>

                            <div>
                                <label className={labelClass}>DNI / CUIT</label>
                                <div className="flex gap-2">
                                    <select
                                        value={form.customer.documentType || "DNI"}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                customer: {
                                                    ...prev.customer,
                                                    documentType: e.target.value,
                                                },
                                            }))
                                        }
                                        className="w-24 bg-gray-800 text-white text-sm rounded-lg px-2 border border-gray-700"
                                    >
                                        <option value="DNI">DNI</option>
                                        <option value="CUIT">CUIT</option>
                                        <option value="CUIL">CUIL</option>
                                        <option value="PASAPORTE">Pasaporte</option>
                                    </select>
                                    <input
                                        type="text"
                                        value={form.customer.documentNumber || ""}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                customer: {
                                                    ...prev.customer,
                                                    documentNumber: e.target.value,
                                                },
                                            }))
                                        }
                                        className={inputClass}
                                        placeholder="Número de documento"
                                    />
                                </div>
                            </div>

                            <div className="md:col-span-2">
                                <label className={labelClass}>Domicilio / Localidad</label>
                                <input
                                    type="text"
                                    value={form.customer.address?.street || ""}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            customer: {
                                                ...prev.customer,
                                                address: {
                                                    ...prev.customer.address,
                                                    street: e.target.value,
                                                },
                                            },
                                        }))
                                    }
                                    className={inputClass}
                                    placeholder="Calle, número, ciudad (opcional para el presupuesto)"
                                />
                            </div>
                        </div>
                    </FormSection>

                    <FormSection
                        id="items"
                        title="Ítems del presupuesto"
                        description="Productos del catálogo, de mayoristas, conceptos manuales o PCs armadas."
                    >
                        <div className="mb-4 flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowInternalSelector(true)}
                                className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-gray-200 border border-gray-700 transition flex items-center gap-1.5"
                            >
                                <span>🏪</span>
                                <span>+ Catálogo Propio</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => openDistributorModal(null)}
                                className="px-3 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-xs font-semibold text-blue-300 border border-blue-500/30 transition flex items-center gap-1.5"
                            >
                                <span>🚚</span>
                                <span>+ Mayoristas</span>
                            </button>
                            <button
                                type="button"
                                onClick={addManualItem}
                                className="px-3 py-1.5 rounded-lg bg-yellow-500/20 hover:bg-yellow-500/30 text-xs font-semibold text-yellow-300 border border-yellow-500/30 transition flex items-center gap-1.5"
                            >
                                <span>✍️</span>
                                <span>+ Manual / Servicio</span>
                            </button>
                            <button
                                type="button"
                                onClick={addCustomPcItem}
                                className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-xs font-semibold text-purple-300 border border-purple-500/30 transition flex items-center gap-1.5"
                            >
                                <span>🖥️</span>
                                <span>+ PC Armada</span>
                            </button>
                        </div>

                        {/* Selector inline para catálogo interno */}
                        {showInternalSelector && (
                            <div className="mb-4 p-4 rounded-xl bg-gray-800/80 border border-brand/50">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-bold text-brand">
                                        Seleccionar producto de la tienda:
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setShowInternalSelector(false)}
                                        className="text-xs text-gray-400 hover:text-white"
                                    >
                                        Cancelar ✕
                                    </button>
                                </div>
                                <ProductSelector
                                    value={null}
                                    statusAll
                                    onChange={(prod) => {
                                        if (prod) addInternalProduct(prod);
                                    }}
                                />
                            </div>
                        )}

                        {/* Tabla de Items */}
                        {form.items.length === 0 ? (
                            <div className="text-center py-12 border-2 border-dashed border-gray-800 rounded-xl text-gray-400">
                                <span className="text-3xl block mb-2">📋</span>
                                <p className="text-sm font-medium text-white mb-1">
                                    No hay ítems agregados al presupuesto
                                </p>
                                <p className="text-xs text-gray-500">
                                    Usá los botones superiores para sumar productos del catálogo, consultar mayoristas o tipear un ítem manual.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {form.items.map((item, idx) => {
                                    // Sólo se avisa en presupuestos guardados y abiertos
                                    const showAlerts = Boolean(priceContext && quote && isQuoteOpen(quote));

                                    if (item.isCustomPc) {
                                        return (
                                            <CustomPcQuoteItem
                                                key={item.id || `pc-${idx}`}
                                                item={item}
                                                onChange={(updated) => replaceItem(idx, updated)}
                                                onRemove={() => removeItem(idx)}
                                                onAddDistributorComponent={() => openDistributorModal(idx)}
                                                componentAlerts={
                                                    showAlerts && priceContext
                                                        ? getCustomPcComponentAlerts(item, priceContext)
                                                        : []
                                                }
                                                onResolveComponentAlert={(ci, action) =>
                                                    resolveComponentAlert(idx, ci, action)
                                                }
                                                describeAlert={describeAlert}
                                                distributorBadge={DISTRIBUTOR_BADGE}
                                                costOptions={costOptions}
                                                priceRate={priceRate}
                                                currency={form.currency}
                                                canAddProducts={canAddProducts}
                                            />
                                        );
                                    }

                                    const originBadge =
                                        item.origin === "distributor" ? (
                                            <span
                                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                                                    DISTRIBUTOR_BADGE[item.distributor || ""] || DISTRIBUTOR_BADGE.elit
                                                }`}
                                            >
                                                {item.distributor || "DISTRIB"}
                                            </span>
                                        ) : item.origin === "manual" ? (
                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">
                                                MANUAL
                                            </span>
                                        ) : (
                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                                TIENDA
                                            </span>
                                        );

                                    const lineGross = Math.max(0, (item.unitPrice || 0) * (item.quantity || 1) - (item.discount || 0));
                                    const lineTaxRate = Number(item.taxRate) || 0;
                                    const lineNet = lineTaxRate > 0 ? lineGross / (1 + lineTaxRate / 100) : lineGross;
                                    const lineIva = lineGross - lineNet;

                                    // Sólo se avisa en presupuestos guardados y abiertos
                                    const priceAlerts =
                                        priceContext && quote && isQuoteOpen(quote)
                                            ? getQuoteItemPriceAlerts(item, priceContext)
                                            : [];

                                    return (
                                        <div key={idx}>
                                        <div
                                            className="bg-gray-800/40 border border-gray-800 p-3 sm:p-4 flex flex-wrap md:flex-nowrap items-start md:items-center gap-3 rounded-t-xl"
                                        >
                                            {/* Imagen del producto si existe */}
                                            <div className="w-10 h-10 rounded-lg bg-gray-900 border border-gray-700 flex items-center justify-center shrink-0 overflow-hidden p-1 self-start md:self-center">
                                                {item.image ? (
                                                    <img
                                                        src={item.image}
                                                        alt={item.name}
                                                        referrerPolicy="no-referrer"
                                                        className="w-full h-full object-contain"
                                                        onError={(e) => {
                                                            (e.currentTarget as HTMLElement).style.display = "none";
                                                        }}
                                                    />
                                                ) : (
                                                    <span className="text-base text-gray-600">📦</span>
                                                )}
                                            </div>

                                            {/* Descripción y SKU */}
                                            <div className="min-w-0 flex-1 basis-[calc(100%-3.25rem)] md:basis-auto">
                                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                                    {originBadge}
                                                    {item.sku && (
                                                        <span className="text-[11px] font-mono text-gray-400">
                                                             SKU: {item.sku}
                                                        </span>
                                                    )}
                                                    {item.costPriceUsd && item.costExchangeRate && (
                                                        <span className="text-[11px] font-mono text-gray-500">
                                                            Costo {formatUsd(item.costPriceUsd)} · dólar{" "}
                                                            {formatArs(item.costExchangeRate)}
                                                        </span>
                                                    )}
                                                </div>
                                                <input
                                                    type="text"
                                                    value={item.name}
                                                    onChange={(e) => updateItem(idx, "name", e.target.value)}
                                                    placeholder="Descripción del ítem..."
                                                    className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-white font-medium outline-none focus:border-brand"
                                                />
                                            </div>

                                            {/* Cantidad */}
                                            <div className="w-20 shrink-0">
                                                <label className="text-[11px] text-gray-400 block mb-1">Cant.</label>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    value={item.quantity}
                                                    onChange={(e) =>
                                                        updateItem(idx, "quantity", Math.max(1, Number(e.target.value) || 1))
                                                    }
                                                    className="w-full bg-gray-900 border border-gray-700 rounded-lg px-2.5 py-1.5 text-sm text-white font-mono text-center outline-none focus:border-brand"
                                                />
                                            </div>

                                            {/* Precio Unitario */}
                                            <div className="min-w-28 flex-1 md:w-32 md:flex-none">
                                                <label className="text-[11px] text-gray-400 block mb-1">Precio Unit. c/IVA ({priceSymbol})</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={item.unitPrice}
                                                    onChange={(e) =>
                                                        updateItem(idx, "unitPrice", Number(e.target.value) || 0)
                                                    }
                                                    className="w-full bg-gray-900 border border-gray-700 rounded-lg px-2.5 py-1.5 text-sm text-white font-mono text-right outline-none focus:border-brand font-semibold"
                                                />
                                            </div>

                                            {/* Alícuota IVA */}
                                            <div className="w-24 shrink-0">
                                                <label className="text-[11px] text-gray-400 block mb-1">IVA %</label>
                                                <select
                                                    value={item.taxRate}
                                                    onChange={(e) =>
                                                        updateItem(idx, "taxRate", Number(e.target.value))
                                                    }
                                                    className="w-full bg-gray-900 border border-gray-700 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-brand"
                                                >
                                                    <option value={10.5}>10.5%</option>
                                                    <option value={21}>21%</option>
                                                    <option value={0}>0% (Exento)</option>
                                                </select>
                                            </div>

                                            {/* Subtotal calculado */}
                                            <div className="w-28 shrink-0 text-right max-md:ml-auto">
                                                <span className="text-[11px] text-gray-400 block mb-1">Subtotal</span>
                                                <span className="text-sm font-bold text-white font-mono block py-0.5">
                                                    {formatMoney(item.subtotal || 0)}
                                                </span>
                                                {lineTaxRate > 0 && (
                                                    <span className="text-[10px] text-gray-400 font-mono block">
                                                        IVA: {formatMoney(lineIva)}
                                                    </span>
                                                )}
                                            </div>

                                            {/* Quitar */}
                                            <button
                                                type="button"
                                                onClick={() => removeItem(idx)}
                                                className="w-8 h-8 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 flex items-center justify-center transition shrink-0 self-end md:self-center"
                                                title="Quitar ítem"
                                            >
                                                ✕
                                            </button>
                                        </div>

                                        <div
                                            className={`border border-t-0 border-gray-800 bg-gray-900/40 px-3 sm:px-4 py-2 ${
                                                priceAlerts.length > 0 ? "" : "rounded-b-xl"
                                            }`}
                                        >
                                            <QuoteLineCost
                                                origin={item.origin}
                                                distributor={item.distributor}
                                                costPrice={item.costPrice}
                                                costSource={item.costSource}
                                                options={item.productId ? costOptions[item.productId] : undefined}
                                                margin={quoteLineMargin({ ...item, exchangeRate: priceRate })}
                                                onChange={(cost) => updateItemCost(idx, cost)}
                                            />
                                        </div>

                                        {priceAlerts.length > 0 && (
                                            <div className="rounded-b-xl border border-t-0 border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                                                <div className="flex-1 text-amber-300 space-y-0.5">
                                                    {priceAlerts.map((alert) => (
                                                        <p key={alert.type}>⚠ {describeAlert(alert)}</p>
                                                    ))}
                                                    <p className="text-amber-200/60">
                                                        Los cambios se aplican al guardar el presupuesto.
                                                    </p>
                                                </div>
                                                <div className="flex gap-2 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => resolveItemAlert(idx, "refresh")}
                                                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-semibold hover:brightness-110 transition"
                                                        title="Usa el costo y el dólar actuales y mantiene el margen sobre el precio de venta"
                                                    >
                                                        Actualizar costo y precio
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => resolveItemAlert(idx, "ignore")}
                                                        className="px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 transition"
                                                    >
                                                        Ignorar
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </FormSection>

                    <FormSection id="condiciones" title="Condiciones y vigencia">
                        <div className="flex flex-col gap-4">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>Fecha de Emisión</label>
                                    <input
                                        type="date"
                                        value={form.date}
                                        onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
                                        className={inputClass}
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className={labelClass}>Fecha de Vencimiento *</label>
                                        {isExpired && (
                                            <span className="text-[11px] font-bold text-red-400">
                                                ⚠️ VENCIDO
                                            </span>
                                        )}
                                    </div>
                                    <input
                                        type="date"
                                        required
                                        value={form.expirationDate}
                                        onChange={(e) =>
                                            setForm((prev) => ({ ...prev, expirationDate: e.target.value }))
                                        }
                                        className={`${inputClass} ${isExpired ? "border-red-500/50 bg-red-500/10" : ""}`}
                                    />

                                    {/* Accesos rápidos de vencimiento */}
                                    <div className="flex items-center gap-1.5 mt-2">
                                        <span className="text-[11px] text-gray-500">Sumar:</span>
                                        {[7, 15, 30].map((days) => (
                                            <button
                                                key={days}
                                                type="button"
                                                onClick={() =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        expirationDate: getDefaultExpirationDate(days),
                                                    }))
                                                }
                                                className="px-2 py-0.5 rounded bg-gray-800 hover:bg-gray-700 text-[10px] text-gray-300 border border-gray-700 transition"
                                            >
                                                +{days}d
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                {mode === "create" && (
                                <div>
                                    <label className={labelClass}>Estado</label>
                                    <select
                                        value={form.status}
                                        onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value as any }))}
                                        className={inputClass}
                                    >
                                        <option value="draft">Borrador</option>
                                        <option value="sent">Enviado al cliente</option>
                                        <option value="accepted">Aceptado</option>
                                        <option value="rejected">Rechazado</option>
                                        <option value="converted">Convertido a Venta</option>
                                    </select>
                                </div>
                                )}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelClass}>Moneda</label>
                                    <select
                                        value={form.currency}
                                        onChange={(e) => changeCurrency(e.target.value as "ARS" | "USD")}
                                        className={inputClass}
                                    >
                                        <option value="ARS">Pesos (ARS)</option>
                                        <option value="USD">Dólares (USD)</option>
                                    </select>
                                </div>

                                {form.currency === "USD" && (
                                    <div>
                                        <label className={labelClass}>Cotiz. USD</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={form.exchangeRate}
                                            onChange={(e) =>
                                                setForm((prev) => ({ ...prev, exchangeRate: Number(e.target.value) || 1 }))
                                            }
                                            className={inputClass}
                                        />
                                        {bnaUsdRate && (
                                            <p className="mt-1 text-xs text-gray-500">
                                                BNA hoy: {formatCurrency(bnaUsdRate)}
                                                {form.exchangeRate !== bnaUsdRate && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setForm((prev) => ({ ...prev, exchangeRate: bnaUsdRate }))
                                                        }
                                                        className="ml-2 text-brand hover:underline"
                                                    >
                                                        Usar
                                                    </button>
                                                )}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>
                            {conversion && conversion.after === form.items && (
                                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                                    Los precios se pasaron a {form.currency === "USD" ? "dólares" : "pesos"}.{" "}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setForm((prev) => ({ ...prev, items: conversion.before }));
                                            setConversion(null);
                                        }}
                                        className="underline hover:text-amber-200"
                                    >
                                        Ya estaban en {form.currency === "USD" ? "dólares" : "pesos"}: volver a los números
                                        anteriores
                                    </button>
                                </p>
                            )}
                            <div>
                                <label className={labelClass}>Cláusula de Validez y Términos (visible en el PDF)</label>
                                <textarea
                                    rows={2}
                                    value={form.terms}
                                    onChange={(e) => setForm((prev) => ({ ...prev, terms: e.target.value }))}
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>Observaciones / Notas adicionales (visible en el PDF)</label>
                                <textarea
                                    rows={2}
                                    value={form.notes}
                                    onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                                    placeholder="Ej: No incluye armado. Entrega en 48hs hábiles. Formas de pago acordadas..."
                                    className={inputClass}
                                />
                            </div>
                        </div>
                    </FormSection>

                </div>

                {/* Escritorio: totales y acciones en la columna derecha, pegados al hacer scroll.
                    En el celular sólo quedan las acciones (PDF, convertir…), al final */}
                <aside className="min-w-0">
                    <div className="flex flex-col gap-4 lg:sticky lg:top-6">
                        <div className="hidden lg:block">
                            <TotalsCard title="Totales" rows={totalsRows} totalLabel={totalLabel} total={formatMoney(total)}>
                                <div className="mt-5 flex flex-col gap-3">
                                    {error && (
                                        <p className="text-xs text-red-400 bg-red-500/10 p-3 rounded-lg border border-red-500/20">
                                            {error}
                                        </p>
                                    )}
                                    {success && (
                                        <p className="text-xs text-green-400 bg-green-500/10 p-3 rounded-lg border border-green-500/20">
                                            {success}
                                        </p>
                                    )}
                                    <button type="submit" disabled={loading} className={`${buttonClass.primary} w-full py-3`}>
                                        {submitLabel}
                                    </button>
                                </div>
                            </TotalsCard>
                        </div>

                        {mode === "edit" && quote?.id && (
                            <section id="acciones" className={`${cardClass} scroll-mt-32 md:scroll-mt-24 space-y-2 p-4 sm:p-6`}>
                                <h2 className="mb-2 text-base font-bold text-white">Acciones</h2>
                                {/* DESCARGAR PDF LETRA X */}
                                <a
                                    href={`/api/admin/quotes/${quote.id}/pdf`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition flex items-center justify-center gap-2"
                                >
                                    <span>📄</span>
                                    <span>Descargar / Imprimir PDF (Letra X)</span>
                                </a>

                                {/* CONVERTIR A VENTA / ORDEN */}
                                {quote.status !== "converted" && (
                                    <button
                                        type="button"
                                        onClick={() => handleConvert()}
                                        disabled={converting}
                                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition flex items-center justify-center gap-2"
                                    >
                                        <span>🛍️</span>
                                        <span>{converting ? "Convirtiendo..." : "Convertir a Venta / Orden"}</span>
                                    </button>
                                )}

                                {quote.orderId && (
                                    <Link
                                        href={`/admin/orders/${quote.orderId}`}
                                        className="w-full py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-emerald-400 text-xs font-medium text-center block transition border border-emerald-500/20"
                                    >
                                        ✓ Ver Orden de Venta vinculada →
                                    </Link>
                                )}

                                <button
                                    type="button"
                                    onClick={handleDelete}
                                    disabled={deleting}
                                    className="w-full py-2 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition"
                                >
                                    {deleting ? "Eliminando..." : "Eliminar Presupuesto"}
                                </button>
                            </section>
                        )}
                    </div>
                </aside>

                    {/* Celular y tablet: total y "Guardar" siempre a mano */}
                    <TotalsActionBar
                        className="lg:hidden lg:col-span-2"
                        rows={totalsRows}
                        totalLabel={totalLabel}
                        total={formatMoney(total)}
                        message={
                            error ? (
                                <span className="text-red-400">{error}</span>
                            ) : success ? (
                                <span className="text-green-400">{success}</span>
                            ) : null
                        }
                    >
                        <button type="submit" disabled={loading} className={buttonClass.primary}>
                            {submitLabel}
                        </button>
                    </TotalsActionBar>
            </form>

            {/* Modal de Crear Cliente */}
            {showCustomerModal && (
                <FormModal title="Nuevo Cliente">
                    <CustomerForm
                        onCancel={() => setShowCustomerModal(false)}
                        onSuccess={(created) => {
                            if (created?.id) {
                                setCustomers((prev) => [...prev, created]);
                                handleSelectCustomer(created.id);
                            }
                            setShowCustomerModal(false);
                        }}
                        mode="create"
                        modal
                    />
                </FormModal>
            )}

            {/* Modal de Mayoristas */}
            <DistributorProductSelectorModal
                isOpen={showDistributorModal}
                onClose={() => {
                    setShowDistributorModal(false);
                    setDistributorTarget(null);
                }}
                onSelect={addDistributorItem}
                quoteUsdRate={form.currency === "USD" && form.exchangeRate > 1 ? form.exchangeRate : null}
            />

            {showConvertDialog && quote && (
                <ConvertQuoteDialog
                    quote={quote}
                    converting={converting}
                    onCancel={() => setShowConvertDialog(false)}
                    onConfirm={handleConvert}
                />
            )}
        </>
    );
}
