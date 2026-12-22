export const revalidate = 86400;

import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
    title: "Garantía: cómo hacer un reclamo",
    description:
        "Paso a paso para pedir la garantía de un producto comprado en MGR Techno: solicitud online, envío o entrega del equipo y seguimiento del caso.",
    alternates: { canonical: "/garantia" },
};

const STEPS = [
    {
        title: "Revisá que esté en garantía",
        text: "El plazo figura en tu factura: según el producto es de 6 o 12 meses desde la compra. Si el fabricante da más tiempo, después de nuestro plazo se gestiona directo con la marca.",
    },
    {
        title: "Cargá la solicitud",
        text: "Completá el formulario con tu documento, el número de pedido o el número de serie, y contanos qué falla tiene. Te damos un número de caso (RMA).",
    },
    {
        title: "Esperá nuestra confirmación",
        text: "Revisamos la solicitud y te contactamos para coordinar la entrega o el envío. No mandes el equipo antes de que te confirmemos.",
    },
    {
        title: "Entregá el equipo completo",
        text: "Con su caja, accesorios, manuales y etiquetas de serie. Al recibirlo te damos un comprobante de ingreso con el número de caso.",
    },
    {
        title: "Revisión técnica",
        text: "Probamos el equipo y, si hace falta, lo gestionamos con el fabricante. Podés seguir el estado online con tu número de caso y tu documento.",
    },
    {
        title: "Resolución",
        text: "Según el diagnóstico: reparación, reemplazo por otro igual o equivalente, o nota de crédito. Te avisamos para retirarlo o coordinar el envío.",
    },
];

const EXCLUSIONS = [
    "Daños físicos, golpes, rayones o pines doblados",
    "Humedad o líquidos",
    "Etiquetas de serie faltantes o alteradas",
    "Intervención técnica ajena a MGR Techno",
    "Mal uso, overclock extremo o modificaciones",
    "Virus o software",
];

export default function WarrantyPage() {
    return (
        <main className="mx-auto max-w-5xl px-4 py-16">
            <div className="mb-12 text-center">
                <h1 className="mb-4 text-4xl font-bold text-white">
                    ¿Cómo pido la <span className="text-brand">garantía</span>?
                </h1>
                <p className="mx-auto max-w-2xl text-lg text-gray-400">
                    Si un producto que compraste presenta una falla, seguí estos pasos. Todo el trámite queda registrado y
                    podés ver en qué etapa está.
                </p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                    <Link href="/garantia/solicitar" className="rounded-xl bg-brand px-8 py-3 font-medium text-white hover:opacity-90">
                        Iniciar solicitud
                    </Link>
                    <Link
                        href="/garantia/estado"
                        className="rounded-xl border border-gray-700 bg-gray-900 px-8 py-3 font-medium text-gray-200 hover:border-gray-500"
                    >
                        Consultar estado
                    </Link>
                </div>
            </div>

            <ol className="mb-16 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {STEPS.map((step, i) => (
                    <li key={step.title} className="rounded-2xl border border-gray-800 bg-gray-900 p-6">
                        <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-brand/30 bg-brand/10 font-bold text-brand">
                            {i + 1}
                        </span>
                        <h2 className="mb-2 text-lg font-semibold text-white">{step.title}</h2>
                        <p className="leading-relaxed text-gray-400">{step.text}</p>
                    </li>
                ))}
            </ol>

            <div className="mb-16 grid grid-cols-1 gap-5 md:grid-cols-2">
                <section className="rounded-2xl border border-gray-800 bg-gray-900 p-6">
                    <h2 className="mb-3 text-xl font-semibold text-white">Qué no cubre la garantía</h2>
                    <ul className="list-disc space-y-1 pl-5 text-gray-400">
                        {EXCLUSIONS.map((e) => (
                            <li key={e}>{e}</li>
                        ))}
                    </ul>
                </section>
                <section className="rounded-2xl border border-gray-800 bg-gray-900 p-6">
                    <h2 className="mb-3 text-xl font-semibold text-white">Para tener en cuenta</h2>
                    <ul className="list-disc space-y-1 pl-5 text-gray-400">
                        <li>La garantía queda sujeta a la revisión técnica: el ingreso del equipo no implica aceptarla.</li>
                        <li>Hacé una copia de tu información antes de entregar discos o equipos: no nos hacemos cargo de datos perdidos.</li>
                        <li>Los costos de envío de la gestión corren por cuenta del cliente.</li>
                    </ul>
                </section>
            </div>

            <p className="text-center text-sm text-gray-500">
                Más detalles en{" "}
                <Link href="/terminos-y-condiciones" className="text-brand hover:underline">
                    Términos y condiciones
                </Link>{" "}
                y{" "}
                <Link href="/cambios-y-devoluciones" className="text-brand hover:underline">
                    Cambios y devoluciones
                </Link>
                .
            </p>
        </main>
    );
}
