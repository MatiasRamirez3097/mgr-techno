import { RMA_STATUS_META, type RmaStatus } from "@/lib/rma/rma";

export function RmaStatusBadge({ status }: { status: RmaStatus }) {
    const meta = RMA_STATUS_META[status];
    return (
        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.color}`}>
            {meta.label}
        </span>
    );
}
