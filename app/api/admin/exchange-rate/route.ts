import { NextRequest, NextResponse } from "next/server";
import { getAdminActor, unauthorized } from "@/app/api/admin/pending-sales/adminSession";
import { isValidRateDate } from "@/lib/money/dailyRate";
import { getUsdRateForDate } from "@/services/exchangeRates/getUsdRateForDate";

/** Dólar oficial BNA (venta) de un día: ?date=AAAA-MM-DD. `rate` es null si no se pudo obtener. */
export async function GET(req: NextRequest) {
    if (!(await getAdminActor())) return unauthorized();
    const date = req.nextUrl.searchParams.get("date") ?? "";
    if (!isValidRateDate(date)) return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
    return NextResponse.json({ date, rate: await getUsdRateForDate(date) });
}
