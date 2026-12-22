"use client";

import { useState, useEffect, useCallback } from "react";
import { useCart } from "@/store/cart";
import { useRouter } from "next/navigation";
import { Session } from "next-auth";
// import { signIn } from "next-auth/react"; // (Lo comento si no lo usás directo acá)
import {
    applyPaymentSurcharge,
    getFinalPrice,
    getMercadoPagoUnitPrice,
    hasActiveInstallmentPromo,
    INSTALLMENT_PROMO_COUNT,
} from "@/lib/pricing";
import { isPaymentAllowedForShipping } from "@/lib/checkout/paymentRules";
import {
    getShippingModifier,
    LOCAL_SHIPPING_COST,
    type ShippingModifierReason,
} from "@/lib/shipping/shippingRules";
import { useStoreSettings } from "@/components/providers/StoreSettingsProvider";
import { LoginModal } from "../LoginModal";

interface Props {
    session: Session | null;
}

type FieldError = {
    path: string[];
    message: string;
};

const PAYMENT_METHODS = [
    { id: "bank_transfer", label: "Transferencia bancaria", icon: "🏦" },
    { id: "cash", label: "Efectivo", icon: "💵" },
    {
        id: "mercadopago",
        label: "Tarjeta de crédito",
        icon: "💳",
    },
] as const;

const SHIPPING_METHODS = [
    {
        id: "local_pickup",
        label: "Retiro en local",
        description: "Sin costo · Caaguazú 3971, Rosario",
    },
    {
        id: "local_shipping",
        label: "Envío por cadetería (Rosario)",
        description:
            "Sólo en Rosario. El costo es dentro de los límites de Circunvalación; fuera de esa zona, consultanos.",
    },
    {
        id: "viacargo",
        label: "Vía Cargo - Retiro en sucursal",
        description: "Ingresa tu código postal para cotizar",
    },
    {
        id: "andreani",
        label: "Envío por Andreani",
        description: "Ingresá tu código postal para cotizar",
    },
    {
        id: "andreani_branch",
        label: "Andreani - Retiro en sucursal",
        description: "Elegí la sucursal de Andreani donde retirás tu pedido",
    },
] as const;

const QUOTABLE_METHODS = ["andreani", "andreani_branch", "viacargo"] as const;

type AndreaniBranchOption = { id: string; name: string; address: string; hours?: string };

const SHIPPING_MESSAGES: Record<ShippingModifierReason, string | null> = {
    none: null,
    all_free: "¡Tenés envío gratis en todos tus productos!",
    bulky: "Se anuló el envío gratis porque agregaste productos voluminosos.",
    all_small:
        "¡Mantuviste el envío gratis por combinar con productos pequeños!",
    mixed: "¡Tenés un 50% de descuento en el envío por combinar estos productos!",
};

const PROVINCIAS = [
    "Buenos Aires",
    "CABA",
    "Catamarca",
    "Chaco",
    "Chubut",
    "Córdoba",
    "Corrientes",
    "Entre Ríos",
    "Formosa",
    "Jujuy",
    "La Pampa",
    "La Rioja",
    "Mendoza",
    "Misiones",
    "Neuquén",
    "Río Negro",
    "Salta",
    "San Juan",
    "San Luis",
    "Santa Cruz",
    "Santa Fe",
    "Santiago del Estero",
    "Tierra del Fuego",
    "Tucumán",
];

export function CheckoutForm({ session }: Props) {
    const router = useRouter();
    const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
    const items = useCart((state) => state.items);
    const clearCart = useCart((state) => state.clearCart);
    const syncProducts = useCart((state) => state.syncProducts);

    // El carrito está guardado en el navegador: al entrar traemos precios,
    // stock y promo de cuotas vigentes para que el total mostrado sea el que
    // cobra el servidor. Se repite sólo si cambian los productos (no las cantidades).
    const cartIdsKey = items.map((i) => i.id).sort().join(",");
    useEffect(() => {
        if (!cartIdsKey) return;
        let cancelled = false;
        fetch("/api/cart/refresh", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: cartIdsKey.split(",") }),
        })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!cancelled && Array.isArray(data?.products)) {
                    syncProducts(data.products);
                }
            })
            .catch(() => {
                // Sin conexión: seguimos con lo guardado; el servidor cobra lo vigente
            });
        return () => {
            cancelled = true;
        };
    }, [cartIdsKey, syncProducts]);

    const billing = session ? (session as any).billing : null;

    const [form, setForm] = useState({
        email: session?.user?.email || "",
        firstName: billing?.firstName || "",
        lastName: billing?.lastName || "",
        address: billing?.address || "",
        city: billing?.city || "",
        state: billing?.state || "",
        postcode: billing?.postcode || "",
        phone: billing?.phone || "",
        documentType: billing?.document?.documentType || "DNI",
        documentNumber: billing?.document?.number || "",
    });

    const [shippingMethod, setShippingMethod] = useState<
        "local_shipping" | "local_pickup" | "andreani" | "andreani_branch" | "viacargo"
    >("local_pickup");

    // Andreani a sucursal: resultado de la búsqueda y elección, ambos atados al código postal
    // (si el cliente cambia el CP, quedan viejos y no se usan)
    const [branchesResult, setBranchesResult] = useState<{
        postcode: string;
        branches: AndreaniBranchOption[];
        error: string;
    } | null>(null);
    const [branchChoice, setBranchChoice] = useState<{ postcode: string; id: string } | null>(null);
    const [chosenPayment, setPaymentMethod] = useState<
        "mercadopago" | "bank_transfer" | "cash"
    >("bank_transfer");
    // Si el envío elegido no admite efectivo, se pasa a transferencia (mismo precio)
    const paymentMethod = isPaymentAllowedForShipping(
        chosenPayment,
        shippingMethod,
    )
        ? chosenPayment
        : "bank_transfer";

    const [shippingCosts, setShippingCosts] = useState<Record<string, number>>(
        {},
    );
    const [shippingErrors, setShippingErrors] = useState<
        Record<string, string>
    >({});
    const [quotingShipping, setQuotingShipping] = useState(false);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | FieldError[] | null>(null);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [success, setSuccess] = useState("");

    const usesListPrice = paymentMethod === "mercadopago";
    const { mercadoPagoSurchargePercent } = useStoreSettings();

    const subtotal = items.reduce((acc, i) => {
        const price = usesListPrice
            ? getMercadoPagoUnitPrice(
                  getFinalPrice(i),
                  i,
                  mercadoPagoSurchargePercent,
              )
            : getFinalPrice(i);
        return acc + price * i.quantity;
    }, 0);

    // Promo de cuotas: con Mercado Pago esos productos van sin recargo; el
    // resto del carrito paga el precio de lista habitual.
    const promoItems = items.filter((i) => hasActiveInstallmentPromo(i));
    const allItemsHavePromo =
        items.length > 0 && promoItems.length === items.length;
    const installmentPromoSavings = promoItems.reduce((acc, i) => {
        const cash = getFinalPrice(i);
        return (
            acc +
            (applyPaymentSurcharge(cash, mercadoPagoSurchargePercent) - cash) *
                i.quantity
        );
    }, 0);

    // ========================================================
    // LÓGICA DE CÁLCULO DE ENVÍO GRATIS Y TAMAÑOS
    // ========================================================
    const { modifier: shippingModifier, reason: shippingReason } =
        getShippingModifier(items);
    const shippingMessage = SHIPPING_MESSAGES[shippingReason];
    const shippingMessageType: "success" | "warning" =
        shippingReason === "bulky" ? "warning" : "success";

    // Costo base devuelto por la API (o fijo)
    const baseShippingCost =
        shippingMethod === "local_pickup"
            ? 0
            : shippingMethod === "local_shipping"
              ? LOCAL_SHIPPING_COST
              : shippingCosts[shippingMethod] || 0;

    // Costo final aplicando el modificador
    const finalShippingCost =
        shippingMethod === "local_pickup"
            ? 0
            : baseShippingCost * shippingModifier;

    const total = subtotal + finalShippingCost;
    // ========================================================

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        let { name, value } = e.target;
        if (name === "postcode") {
            value = value.replace(/\D/g, "").slice(0, 4);
        }
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const cotizarEnvio = useCallback(
        async (postcode: string) => {
            if (postcode.length < 4) return;

            setQuotingShipping(true);
            setShippingErrors({});

            const methodsToQuote = QUOTABLE_METHODS;
            const newCosts: Record<string, number> = {};
            const newErrors: Record<string, string> = {};

            try {
                await Promise.all(
                    methodsToQuote.map(async (method) => {
                        try {
                            const res = await fetch("/api/shipping", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                    postcode,
                                    shippingMethod: method,
                                    items: items.map((i) => ({
                                        id: i.id.split("|")[0],
                                        quantity: i.quantity,
                                    })),
                                }),
                            });

                            const data = await res.json();
                            // Andreani responde 200 con { total: 0, error } cuando no cotiza
                            if (
                                !res.ok ||
                                data === "error" ||
                                data?.error ||
                                typeof data?.total !== "number" ||
                                data.total <= 0
                            ) {
                                throw new Error(
                                    data?.error ||
                                        "No disponible para este código postal",
                                );
                            }

                            newCosts[method] = data.total;
                        } catch (error: any) {
                            newErrors[method] = error.message;
                        }
                    }),
                );

                setShippingCosts(newCosts);
                setShippingErrors(newErrors);
            } finally {
                setQuotingShipping(false);
            }
        },
        [items],
    );

    useEffect(() => {
        if (form.postcode.length === 4) {
            cotizarEnvio(form.postcode);
        } else {
            setShippingCosts({});
            setShippingErrors({});
        }
    }, [form.postcode, cotizarEnvio]);

    // Sucursales de Andreani del código postal (no dependen del carrito)
    useEffect(() => {
        const postcode = form.postcode;
        if (postcode.length !== 4) return;

        let cancelled = false;
        fetch(`/api/shipping/andreani-branches?postcode=${postcode}`)
            .then(async (res) => {
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || "No se pudieron cargar las sucursales");
                return (data.branches || []) as AndreaniBranchOption[];
            })
            .then((branches) => {
                if (cancelled) return;
                setBranchesResult({
                    postcode,
                    branches,
                    error: branches.length ? "" : "No hay sucursales de Andreani para este código postal",
                });
            })
            .catch((e: unknown) => {
                if (cancelled) return;
                setBranchesResult({
                    postcode,
                    branches: [],
                    error: e instanceof Error ? e.message : "No se pudieron cargar las sucursales",
                });
            });
        return () => {
            cancelled = true;
        };
    }, [form.postcode]);

    const currentBranches = branchesResult?.postcode === form.postcode ? branchesResult : null;
    const andreaniBranches = currentBranches?.branches ?? [];
    const branchesError = currentBranches?.error ?? "";
    const branchesLoading = form.postcode.length === 4 && !currentBranches;
    // Con una sola sucursal se elige sola
    const selectedBranchId =
        branchChoice?.postcode === form.postcode
            ? branchChoice?.id ?? ""
            : andreaniBranches.length === 1
              ? andreaniBranches[0].id
              : "";
    const selectedBranch = andreaniBranches.find((b) => b.id === selectedBranchId);
    const setSelectedBranchId = (id: string) => setBranchChoice({ postcode: form.postcode, id });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (items.length === 0) return;

        if (
            (QUOTABLE_METHODS as readonly string[]).includes(shippingMethod) &&
            !shippingCosts[shippingMethod]
        ) {
            setError(
                "Por favor esperá la cotización del envío o verifica tu código postal.",
            );
            return;
        }

        if (shippingMethod === "andreani_branch" && !selectedBranch) {
            setError("Elegí la sucursal de Andreani donde vas a retirar tu pedido.");
            return;
        }

        setLoading(true);
        setError("");
        setFieldErrors({});

        try {
            const paymentMap = {
                mercadopago: { method: "mercadopago", title: "Mercado Pago" },
                bank_transfer: {
                    method: "bank_transfer",
                    title: "Transferencia bancaria",
                },
                cash: { method: "cash", title: "Efectivo" },
            };

            const selectedPayment = paymentMap[paymentMethod];

            const res = await fetch("/api/checkout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    source: "ecommerce",
                    customerId: session
                        ? (session as any).customerId
                        : undefined,
                    customerEmail: form.email,
                    billing: {
                        firstName: form.firstName,
                        lastName: form.lastName,
                        address: form.address,
                        city: form.city,
                        state: form.state,
                        postcode: form.postcode,
                        phone: form.phone,
                        country: "AR",
                        document: {
                            documentType: form.documentType,
                            number: form.documentNumber,
                        },
                    },
                    shipping: {
                        firstName: form.firstName,
                        lastName: form.lastName,
                        address: form.address,
                        city: form.city,
                        state: form.state,
                        postcode: form.postcode,
                        phone: form.phone,
                        country: "AR",
                    },
                    items: items.map((i) => {
                        const [realProductId, inventoryId] = i.id.split("|");
                        return {
                            productId: realProductId,
                            inventoryId: inventoryId || undefined,
                            quantity: i.quantity,
                        };
                    }),
                    payments: [
                        {
                            method: selectedPayment.method,
                            title: selectedPayment.title,
                            status: "pending",
                            amount: total,
                        },
                    ],
                    shippingMethod: {
                        method: shippingMethod,
                        title:
                            shippingMethod === "local_pickup"
                                ? "Retiro en local"
                                : shippingMethod === "local_shipping"
                                  ? "Envío por cadetería (Rosario)"
                                  : shippingMethod === "viacargo"
                                    ? "Vía Cargo"
                                    : shippingMethod === "andreani_branch"
                                      ? "Andreani - Retiro en sucursal"
                                      : "Andreani",
                        // Costo base: el servidor recotiza y aplica la regla de envío gratis
                        cost: baseShippingCost,
                        // El servidor la valida contra Andreani y guarda sus datos
                        ...(shippingMethod === "andreani_branch" && selectedBranch
                            ? { andreaniBranch: { id: selectedBranch.id } }
                            : {}),
                    },
                    notes: "",
                }),
                credentials: "include",
            });

            const data = await res.json();

            if (!res.ok) {
                setError(data.error);

                if (Array.isArray(data.error)) {
                    const errors = Object.fromEntries(
                        data.error.map((e: any) => [
                            e.path.join("."),
                            e.message,
                        ]),
                    );
                    setFieldErrors(errors);
                }
                throw new Error(data.error);
            }

            // LIMPIAMOS EL CARRITO
            clearCart();

            // 🔥 NUEVO: SI HAY UN INIT_POINT, REDIRIGIMOS A MERCADOPAGO
            if (data.init_point) {
                setSuccess("Redirigiendo a Mercado Pago...");
                // Usamos window.location para salir de nuestra página e ir a la de MP
                window.location.href = data.init_point;
                return;
            }

            // SI NO ES MERCADOPAGO (Transferencia/Efectivo) VAMOS AL SUCCESS LOCAL
            setSuccess("Compra exitosa!");

            router.push(`/checkout/success?order=${data.order}`);
        } catch (e) {
            console.log(e);
            setLoading(false);
        }
    };

    if (items.length === 0) {
        return (
            <div className="text-center py-20 text-gray-400">
                <p className="text-lg">Tu carrito está vacío</p>
            </div>
        );
    }

    return (
        <>
            <LoginModal
                isOpen={isLoginModalOpen}
                onClose={() => setIsLoginModalOpen(false)}
            />
            <form
                onSubmit={handleSubmit}
                className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
                <div className="lg:col-span-2 flex flex-col gap-6">
                    {/* ... (SECCIÓN DE AVISO DE LOGIN Y DATOS PERSONALES IGUAL QUE ANTES) ... */}
                    {!session && (
                        <div className="bg-gray-800 p-5 rounded-2xl border border-gray-700 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                            <div>
                                <h3 className="text-white font-medium">
                                    ¿Ya tenés una cuenta?
                                </h3>
                                <p className="text-sm text-gray-400 mt-1">
                                    Iniciá sesión para cargar tus datos más
                                    rápido y hacer seguimiento de tu pedido.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsLoginModalOpen(true)}
                                className="bg-gray-700 hover:bg-gray-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium transition-colors border border-gray-600 shrink-0"
                            >
                                Iniciar sesión
                            </button>
                        </div>
                    )}

                    <section className="bg-gray-900 rounded-2xl p-6 border border-gray-800">
                        {/* Contenido de datos personales omitido por brevedad, se mantiene igual */}
                        <h2 className="text-lg font-bold text-white mb-4">
                            Datos personales
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="sm:col-span-2">
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Correo electrónico
                                </label>
                                <input
                                    type="email"
                                    name="email"
                                    value={form.email}
                                    onChange={handleChange}
                                    readOnly={!!session}
                                    required
                                    placeholder="tu@email.com"
                                    className={`w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border outline-none transition-colors ${
                                        fieldErrors["email"]
                                            ? "border-red-500 focus:border-red-500"
                                            : "border-gray-700 focus:border-brand"
                                    } ${session ? "opacity-60 cursor-not-allowed" : ""}`}
                                />
                            </div>
                            {/* ... Resto de los inputs de datos personales ... */}
                            <div>
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Nombre
                                </label>
                                <input
                                    name="firstName"
                                    value={form.firstName}
                                    onChange={handleChange}
                                    required
                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border border-gray-700 focus:border-brand outline-none transition-colors"
                                />
                            </div>
                            <div>
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Apellido
                                </label>
                                <input
                                    name="lastName"
                                    value={form.lastName}
                                    onChange={handleChange}
                                    required
                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border border-gray-700 focus:border-brand outline-none transition-colors"
                                />
                            </div>
                            <div>
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Tipo documento
                                </label>
                                <select
                                    name="documentType"
                                    value={form.documentType}
                                    onChange={handleSelectChange}
                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border border-gray-700 focus:border-brand outline-none transition-colors"
                                >
                                    <option value="DNI">DNI</option>
                                    <option value="CUIL">CUIL</option>
                                    <option value="CUIT">CUIT</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Número de documento
                                </label>
                                <input
                                    name="documentNumber"
                                    value={form.documentNumber}
                                    onChange={handleChange}
                                    required
                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border border-gray-700 focus:border-brand outline-none transition-colors"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Dirección
                                </label>
                                <input
                                    name="address"
                                    value={form.address}
                                    onChange={handleChange}
                                    required
                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border border-gray-700 focus:border-brand outline-none transition-colors"
                                />
                            </div>
                            <div>
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Ciudad
                                </label>
                                <input
                                    name="city"
                                    value={form.city}
                                    onChange={handleChange}
                                    required
                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border border-gray-700 focus:border-brand outline-none transition-colors"
                                />
                            </div>
                            <div>
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Provincia
                                </label>
                                <select
                                    name="state"
                                    value={form.state}
                                    onChange={handleSelectChange}
                                    required
                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border border-gray-700 focus:border-brand outline-none transition-colors"
                                >
                                    <option value="">
                                        Seleccioná una provincia
                                    </option>
                                    {PROVINCIAS.map((p) => (
                                        <option key={p} value={p}>
                                            {p}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Código postal
                                </label>
                                <input
                                    name="postcode"
                                    value={form.postcode}
                                    onChange={handleChange}
                                    required
                                    placeholder="Ej: 2000"
                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border border-gray-700 focus:border-brand outline-none transition-colors"
                                />
                            </div>
                            <div>
                                <label className="text-sm text-gray-400 mb-1 block">
                                    Teléfono
                                </label>
                                <input
                                    name="phone"
                                    value={form.phone}
                                    onChange={handleChange}
                                    required
                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-4 py-3 border border-gray-700 focus:border-brand outline-none transition-colors"
                                />
                            </div>
                        </div>
                    </section>

                    {/* ---------- MÉTODO DE ENVÍO ---------- */}
                    <section className="bg-gray-900 rounded-2xl p-6 border border-gray-800">
                        <h2 className="text-lg font-bold text-white mb-4">
                            Método de envío
                        </h2>

                        {/* MENSAJE INFORMATIVO DE BENEFICIO DE ENVÍO */}
                        {shippingMessage &&
                            shippingMethod !== "local_pickup" && (
                                <div
                                    className={`mb-5 p-4 rounded-xl border flex gap-3 text-sm font-medium ${
                                        shippingMessageType === "warning"
                                            ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                                            : "bg-green-500/10 border-green-500/20 text-green-400"
                                    }`}
                                >
                                    <span className="text-lg shrink-0 mt-0.5">
                                        {shippingMessageType === "warning"
                                            ? "⚠️"
                                            : "🚚"}
                                    </span>
                                    <p className="leading-snug">
                                        {shippingMessage}
                                    </p>
                                </div>
                            )}

                        <div className="flex flex-col gap-3">
                            {SHIPPING_METHODS.map((method) => {
                                const isQuotable = (
                                    QUOTABLE_METHODS as readonly string[]
                                ).includes(method.id);
                                const rawCost = shippingCosts[method.id];
                                const mError = shippingErrors[method.id];

                                // Calculamos el precio de CADA método para mostrarlo en la lista
                                const displayCost =
                                    method.id === "local_shipping"
                                        ? LOCAL_SHIPPING_COST * shippingModifier
                                        : rawCost !== undefined
                                          ? rawCost * shippingModifier
                                          : undefined;

                                return (
                                    <label
                                        key={method.id}
                                        className={`flex items-start gap-4 p-4 rounded-xl border cursor-pointer transition-colors ${
                                            shippingMethod === method.id
                                                ? "border-brand bg-brand/10"
                                                : "border-gray-700 hover:border-gray-600"
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="shippingMethod"
                                            value={method.id}
                                            checked={
                                                shippingMethod === method.id
                                            }
                                            onChange={() =>
                                                setShippingMethod(
                                                    method.id as any,
                                                )
                                            }
                                            className="mt-1 accent-brand"
                                        />
                                        <div className="flex-1">
                                            <p className="text-sm font-medium text-white">
                                                {method.label}
                                            </p>
                                            <p className="text-xs text-gray-400 mt-0.5">
                                                {method.description}
                                            </p>

                                            {isQuotable && (
                                                <div className="mt-2 min-h-[20px]">
                                                    {quotingShipping && (
                                                        <p className="text-xs text-gray-400 flex items-center gap-1">
                                                            Cotizando...
                                                        </p>
                                                    )}

                                                    {mError &&
                                                        !quotingShipping && (
                                                            <p className="text-xs text-red-400">
                                                                {mError}
                                                            </p>
                                                        )}

                                                    {displayCost !==
                                                        undefined &&
                                                        !quotingShipping && (
                                                            <p className="text-xs text-green-400 font-medium">
                                                                Costo de envío:{" "}
                                                                {displayCost ===
                                                                0
                                                                    ? "Gratis"
                                                                    : `$${displayCost.toLocaleString("es-AR")}`}
                                                            </p>
                                                        )}

                                                    {form.postcode.length < 4 &&
                                                        !quotingShipping && (
                                                            <p className="text-xs text-amber-400/90 leading-snug mt-1.5">
                                                                ℹ️ Ingresá tu
                                                                código postal (4
                                                                dígitos) arriba.
                                                            </p>
                                                        )}
                                                </div>
                                            )}

                                            {method.id === "andreani_branch" &&
                                                shippingMethod === "andreani_branch" &&
                                                form.postcode.length === 4 && (
                                                    <div className="mt-3">
                                                        {branchesLoading ? (
                                                            <p className="text-xs text-gray-400">
                                                                Buscando sucursales...
                                                            </p>
                                                        ) : branchesError ? (
                                                            <p className="text-xs text-red-400">
                                                                {branchesError}
                                                            </p>
                                                        ) : (
                                                            <>
                                                                <select
                                                                    aria-label="Sucursal de Andreani"
                                                                    value={selectedBranchId}
                                                                    onChange={(e) =>
                                                                        setSelectedBranchId(e.target.value)
                                                                    }
                                                                    className="w-full bg-gray-800 text-white text-sm rounded-lg px-3 py-2.5 border border-gray-700 focus:border-brand outline-none"
                                                                >
                                                                    <option value="">
                                                                        Elegí una sucursal…
                                                                    </option>
                                                                    {andreaniBranches.map((b) => (
                                                                        <option key={b.id} value={b.id}>
                                                                            {b.name}
                                                                            {b.address ? ` — ${b.address}` : ""}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                                {selectedBranch?.hours && (
                                                                    <p className="text-xs text-gray-400 mt-1.5">
                                                                        Horario: {selectedBranch.hours}
                                                                    </p>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                )}
                                        </div>

                                        <span className="text-sm font-bold text-white shrink-0">
                                            {method.id === "local_pickup" ||
                                            displayCost === 0
                                                ? "Gratis"
                                                : displayCost !== undefined
                                                  ? `$${displayCost.toLocaleString("es-AR")}`
                                                  : ""}
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                    </section>

                    {/* ---------- MÉTODO DE PAGO ---------- */}
                    <section className="bg-gray-900 rounded-2xl p-6 border border-gray-800">
                        {/* Contenido omitido por brevedad, se mantiene igual */}
                        <h2 className="text-lg font-bold text-white mb-4">
                            Método de pago
                        </h2>
                        <div className="flex flex-col gap-3">
                            {PAYMENT_METHODS.map((method) => {
                                const allowed = isPaymentAllowedForShipping(
                                    method.id,
                                    shippingMethod,
                                );
                                return (
                                <label
                                    key={method.id}
                                    className={`flex items-center gap-4 p-4 rounded-xl border transition-colors ${
                                        !allowed
                                            ? "border-gray-800 opacity-60 cursor-not-allowed"
                                            : paymentMethod === method.id
                                              ? "cursor-pointer border-brand bg-brand/10"
                                              : "cursor-pointer border-gray-700 hover:border-gray-600"
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="paymentMethod"
                                        value={method.id}
                                        checked={paymentMethod === method.id}
                                        disabled={!allowed}
                                        onChange={() =>
                                            setPaymentMethod(method.id as any)
                                        }
                                        className="accent-brand"
                                    />
                                    <span className="text-lg">
                                        {method.icon}
                                    </span>
                                    <span className="flex flex-col gap-0.5">
                                        <span className="text-sm font-medium text-white">
                                            {method.label}
                                        </span>
                                        {!allowed && (
                                            <span className="text-xs text-gray-400">
                                                Sólo con retiro en el local o
                                                cadetería en Rosario
                                            </span>
                                        )}
                                        {method.id === "mercadopago" &&
                                            promoItems.length > 0 && (
                                                <span className="text-xs font-semibold text-sky-400">
                                                    {allItemsHavePromo
                                                        ? `${INSTALLMENT_PROMO_COUNT} cuotas sin interés al mismo precio que en efectivo`
                                                        : `${promoItems.length} producto${promoItems.length !== 1 ? "s" : ""} sin recargo, en ${INSTALLMENT_PROMO_COUNT} cuotas sin interés`}
                                                </span>
                                            )}
                                    </span>
                                </label>
                                );
                            })}
                        </div>
                    </section>
                </div>

                {/* ---------- COLUMNA DERECHA: RESUMEN ---------- */}
                <div className="flex flex-col gap-4">
                    <section className="bg-gray-900 rounded-2xl p-6 border border-gray-800 sticky top-24">
                        <h2 className="text-lg font-bold text-white mb-4">
                            Resumen
                        </h2>

                        <div className="flex flex-col gap-4 mb-4">
                            {items.map((item) => {
                                const localFinalPrice = getFinalPrice(item);
                                const price = usesListPrice
                                    ? getMercadoPagoUnitPrice(
                                          localFinalPrice,
                                          item,
                                          mercadoPagoSurchargePercent,
                                      )
                                    : localFinalPrice;
                                return (
                                    <div
                                        key={item.id}
                                        className="flex gap-4 items-start"
                                    >
                                        <div className="w-14 h-14 bg-gray-800 rounded-md overflow-hidden shrink-0 border border-gray-700 flex items-center justify-center">
                                            {item.image ||
                                            item.bundleItems?.[0]?.image ? (
                                                <img
                                                    src={
                                                        item.image ||
                                                        item.bundleItems?.[0]
                                                            ?.image
                                                    }
                                                    alt={item.name}
                                                    className="w-full h-full object-contain"
                                                />
                                            ) : (
                                                <span className="text-[9px] font-bold text-gray-500">
                                                    MGR
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <p className="text-sm text-gray-200 line-clamp-2">
                                                {item.name}
                                            </p>
                                            <div className="flex items-center gap-2 mt-1">
                                                {item.salePrice && (
                                                    <span className="text-xs text-gray-500 line-through">
                                                        $
                                                        {item.regularPrice.toLocaleString(
                                                            "es-AR",
                                                        )}
                                                    </span>
                                                )}
                                                <span className="text-sm text-white font-medium">
                                                    $
                                                    {price.toLocaleString(
                                                        "es-AR",
                                                    )}
                                                </span>
                                            </div>
                                            {usesListPrice &&
                                                hasActiveInstallmentPromo(
                                                    item,
                                                ) && (
                                                    <span className="mt-1 inline-block rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-sky-400">
                                                        Sin recargo ·{" "}
                                                        {INSTALLMENT_PROMO_COUNT}{" "}
                                                        cuotas sin interés
                                                    </span>
                                                )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="border-t border-gray-700 pt-4 flex flex-col gap-2">
                            {usesListPrice && !allItemsHavePromo && (
                                <div className="flex items-start gap-2 bg-amber-400/10 border border-amber-400/20 rounded-lg px-3 py-2 mb-1">
                                    <span className="text-amber-400 text-xs mt-0.5">
                                        ⚠
                                    </span>
                                    <p className="text-xs text-amber-400">
                                        {promoItems.length > 0
                                            ? "Se aplica precio de lista a los productos sin la promo de cuotas"
                                            : "Se aplica precio de lista para este método de pago"}
                                    </p>
                                </div>
                            )}
                            {usesListPrice && promoItems.length > 0 && (
                                <div className="flex flex-col gap-0.5 bg-sky-500/10 border border-sky-500/30 rounded-lg px-3 py-2 mb-1">
                                    <p className="text-xs font-semibold text-sky-300">
                                        {allItemsHavePromo
                                            ? `Pagás el precio de contado en hasta ${INSTALLMENT_PROMO_COUNT} cuotas sin interés`
                                            : `Los productos con la promo van sin recargo, en hasta ${INSTALLMENT_PROMO_COUNT} cuotas sin interés`}
                                    </p>
                                    {installmentPromoSavings > 0 && (
                                        <p className="text-xs text-emerald-400">
                                            Ahorrás $
                                            {installmentPromoSavings.toLocaleString(
                                                "es-AR",
                                            )}{" "}
                                            de recargo
                                        </p>
                                    )}
                                </div>
                            )}
                            <div className="flex justify-between text-sm text-gray-400">
                                <span>Subtotal</span>
                                <span>${subtotal.toLocaleString("es-AR")}</span>
                            </div>
                            <div className="flex justify-between text-sm text-gray-400">
                                <span>Envío</span>
                                <span>
                                    {shippingMethod === "local_pickup" ||
                                    finalShippingCost === 0
                                        ? "Gratis"
                                        : quotingShipping
                                          ? "Cotizando..."
                                          : shippingMethod ===
                                                  "local_shipping" ||
                                              shippingCosts[shippingMethod] !==
                                                  undefined
                                            ? `$${finalShippingCost.toLocaleString("es-AR")}`
                                            : "Ingresa tu CP"}
                                </span>
                            </div>
                            <div className="flex justify-between text-base font-bold text-white mt-2">
                                <span>Total</span>
                                <span>${total.toLocaleString("es-AR")}</span>
                            </div>
                        </div>

                        {error &&
                            (Array.isArray(error) ? (
                                error.map((e, i) => (
                                    <p
                                        key={i}
                                        className="text-sm text-red-400 mt-2"
                                    >
                                        {e.message}
                                    </p>
                                ))
                            ) : (
                                <p className="text-sm text-red-400 mt-2">
                                    {error}
                                </p>
                            ))}

                        {success && (
                            <p className="text-sm text-green-400 mt-2">
                                {success}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={loading || quotingShipping}
                            className="w-full mt-6 py-3 rounded-xl text-white font-medium bg-brand hover:brightness-110 disabled:opacity-50 transition-all"
                        >
                            {loading ? "Procesando..." : "Confirmar pedido"}
                        </button>
                    </section>
                </div>
            </form>
        </>
    );
}
