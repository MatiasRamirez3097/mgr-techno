import Link from "next/link";
import { serialHref } from "@/lib/inventory/serial";

/** Seriales como links a su ficha: "(S/N: A, B)". */
export function SerialLinks({ serials, className = "" }: { serials: string[]; className?: string }) {
    if (serials.length === 0) return null;
    return (
        <span className={`font-mono ${className}`}>
            (S/N:{" "}
            {serials.map((serial, i) => (
                <span key={`${serial}-${i}`}>
                    {i > 0 && ", "}
                    <Link href={serialHref(serial)} className="underline decoration-dotted underline-offset-2 hover:text-white">
                        {serial}
                    </Link>
                </span>
            ))}
            )
        </span>
    );
}
