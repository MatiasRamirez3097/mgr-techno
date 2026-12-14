import type { Metadata } from "next";
import Link from "next/link";
import { RmaStatusLookup } from "@/components/rma/RmaStatusLookup";

export const metadata: Metadata = {
    title: "Estado de mi garantía",
    description: "Consultá en qué etapa está tu caso de garantía en MGR Techno.",
    alternates: { canonical: "/garantia/estado" },
};

export default function RmaStatusPage() {
    return (
        <main className="mx-auto max-w-3xl px-4 py-16">
            <h1 className="mb-3 text-3xl font-bold text-white">Estado de mi garantía</h1>
            <p className="mb-8 text-gray-400">
                Ingresá el número de caso que te dimos (también figura en el comprobante de ingreso) y el documento con el
                que hiciste la solicitud. ¿Todavía no la hiciste?{" "}
                <Link href="/garantia/solicitar" className="text-brand hover:underline">
                    Iniciá una solicitud
                </Link>
                .
            </p>
            <RmaStatusLookup />
        </main>
    );
}
