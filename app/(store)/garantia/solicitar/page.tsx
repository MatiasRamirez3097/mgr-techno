import type { Metadata } from "next";
import Link from "next/link";
import { RmaRequestForm } from "@/components/rma/RmaRequestForm";

export const metadata: Metadata = {
    title: "Solicitar garantía",
    description: "Iniciá el reclamo de garantía de un producto comprado en MGR Techno.",
    alternates: { canonical: "/garantia/solicitar" },
};

export default function RmaRequestPage() {
    return (
        <main className="mx-auto max-w-3xl px-4 py-16">
            <h1 className="mb-3 text-3xl font-bold text-white">Solicitar garantía</h1>
            <p className="mb-8 text-gray-400">
                Completá tus datos y contanos qué pasa. Antes de empezar, mirá{" "}
                <Link href="/garantia" className="text-brand hover:underline">
                    cómo funciona el trámite
                </Link>
                .
            </p>
            <RmaRequestForm />
        </main>
    );
}
