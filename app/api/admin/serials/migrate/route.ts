import { NextResponse } from "next/server";
import { getAdminActor, handlePendingSaleError, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { getSerialMigrationStatus, migrateSerialHistory } from "@/services/serials/migrateSerialHistory";

export async function GET() {
    if (!(await getAdminActor())) return unauthorized();
    try {
        return NextResponse.json(await getSerialMigrationStatus());
    } catch (error) {
        return handlePendingSaleError(error, "Error consultando la migración de seriales");
    }
}

/** Normaliza los seriales cargados, cambia el índice y reconstruye el historial. */
export async function POST() {
    if (!(await getAdminActor())) return unauthorized();
    try {
        return NextResponse.json(await migrateSerialHistory());
    } catch (error) {
        return handlePendingSaleError(error, "Error migrando los seriales");
    }
}
