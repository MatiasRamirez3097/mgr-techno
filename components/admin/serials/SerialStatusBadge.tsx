import { SERIAL_STATUS_META } from "@/lib/inventory/serial";

export function SerialStatusBadge({ status }: { status: string }) {
    const meta = SERIAL_STATUS_META[status] ?? { label: status, color: "bg-gray-500/15 text-gray-300 border-gray-500/30" };
    return (
        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.color}`}>
            {meta.label}
        </span>
    );
}
