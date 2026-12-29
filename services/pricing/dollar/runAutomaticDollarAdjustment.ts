import { buildDollarDigest, classifyAutomatic, DOLLAR_ADJUSTMENT_BATCH } from "@/lib/dollarAdjustment";
import { connectDB } from "@/lib/mongodb";
import { sendDiscordNotification } from "@/lib/notifications/discord/sendDiscordNotification";
import { todayInStoreTimeZone } from "@/lib/utils/orderDate";
import { DistributorSyncStateModel } from "@/models/DistributorSyncState";
import { acquireSyncLock, releaseSyncLock } from "@/services/distributors/syncLock";
import { applyDollarAdjustment } from "./applyDollarAdjustment";
import { computeDollarAdjustments } from "./computeDollarAdjustments";
import { getDollarAutomation } from "./dollarSettings";

const STATE_ID = "dollar-adjustment";
const LOCK_MS = 6 * 60 * 1000;
// El cron tiene 300 s: no se empieza otra tanda pasado este tiempo
const TIME_BUDGET_MS = 150 * 1000;

/**
 * Ajuste automático por dólar. Lo llama un cron cada hora y trabaja una vez por día, cuando ya está
 * guardada la cotización de las 17 hs. Según el modo configurado avisa por Discord o aplica las
 * subas; las bajas y las variaciones demasiado grandes sólo las avisa.
 */
export async function runAutomaticDollarAdjustment(now = new Date()) {
    await connectDB();
    const automation = await getDollarAutomation();
    if (automation.mode === "off") return { status: "off" as const };

    const today = todayInStoreTimeZone(now);
    const isDone = async () => Boolean(await DistributorSyncStateModel.exists({ _id: STATE_ID, lastRateDate: today }));
    if (await isDone()) return { status: "done" as const };
    if (!(await acquireSyncLock(STATE_ID, LOCK_MS))) return { status: "locked" as const };

    try {
        // Otra ejecución pudo terminar mientras se esperaba el lock
        if (await isDone()) return { status: "done" as const };
        const { rate, adjustments } = await computeDollarAdjustments(now);
        if (rate?.date !== today) return { status: "waiting_rate" as const };

        const byAction = (action: ReturnType<typeof classifyAutomatic>) =>
            adjustments.filter((a) => classifyAutomatic(a.rateChange, automation) === action);
        const ups = byAction("apply");

        let applied = 0;
        const errors: { name: string; error: string }[] = [];
        let pending = automation.mode === "apply" ? ups.map((a) => a.product._id.toString()) : [];
        let adjustmentId: string | null = null;
        const startedAt = Date.now();
        while (pending.length > 0 && Date.now() - startedAt < TIME_BUDGET_MS) {
            // Si se apagó o se deshizo un ajuste mientras corría, no sigue
            if ((await getDollarAutomation()).mode !== "apply") return { status: "stopped" as const, applied };
            const result = await applyDollarAdjustment(
                { rate: rate.rate, adjustmentId, productIds: pending.slice(0, DOLLAR_ADJUSTMENT_BATCH) },
                "Automático",
            );
            adjustmentId = result.adjustmentId;
            applied += result.updated;
            errors.push(...result.errors);
            pending = pending.slice(DOLLAR_ADJUSTMENT_BATCH);
        }

        // Las propuestas se avisan sólo si cambió el dólar: si no, se repetirían todos los días
        const state = await DistributorSyncStateModel.findById(STATE_ID, { lastNotifiedRate: 1 }).lean<{
            lastNotifiedRate?: number | null;
        }>();
        const rateMoved = state?.lastNotifiedRate !== rate.rate;
        const digest = buildDollarDigest({
            rate: rate.rate,
            applied,
            pending: pending.length,
            errors,
            proposedUps: automation.mode === "notify" && rateMoved ? ups.length : 0,
            proposedDowns: rateMoved ? byAction("down").length : 0,
            blocked: rateMoved ? byAction("blocked").length : 0,
            maxPercent: automation.maxPercent,
            url: `${process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || ""}/admin/comparator/dollar`,
        });
        if (digest) {
            // Un aviso que falla no tiene que frenar ni repetir el ajuste
            await sendDiscordNotification({ ...digest, color: 0xf59e0b }).catch((error) => {
                console.error("Error avisando el ajuste por dólar:", error);
            });
        }

        // Si quedaron productos, la próxima hora sigue con el resto
        await DistributorSyncStateModel.updateOne(
            { _id: STATE_ID },
            { $set: { lastNotifiedRate: rate.rate, ...(pending.length === 0 ? { lastRateDate: today } : {}) } },
        );
        return { status: "ok" as const, applied, pending: pending.length, errors: errors.length };
    } finally {
        await releaseSyncLock(STATE_ID);
    }
}
