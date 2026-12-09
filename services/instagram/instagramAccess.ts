import { createHash } from "node:crypto";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { InstagramAccountModel } from "@/models/InstagramAccount";
import { getInstagramMe, refreshInstagramToken } from "@/lib/instagram/graph";
import type { InstagramConnectionStatus } from "@/types/shared/instagram";

const ACCOUNT_ID = "instagram";
// Se renueva una vez por semana (dura 60 días): hay margen de sobra si el cron falla algunos días
const REFRESH_EVERY_MS = 7 * 24 * 3600 * 1000;

interface AccountDoc {
    accessToken?: string | null;
    envTokenFingerprint?: string | null;
    tokenExpiresAt?: Date | null;
    tokenRefreshedAt?: Date | null;
    userId?: string | null;
    username?: string | null;
    lastError?: string | null;
    lastErrorAt?: Date | null;
}

const fingerprint = (token: string) => createHash("sha256").update(token).digest("hex");

async function loadAccount(): Promise<AccountDoc | null> {
    await connectDB();
    return InstagramAccountModel.findById(ACCOUNT_ID).select("+accessToken +envTokenFingerprint").lean<AccountDoc>();
}

/**
 * Token y cuenta para llamar a la API. El token guardado (renovado por el cron) tiene prioridad;
 * si la variable INSTAGRAM_ACCESS_TOKEN cambió (se generó uno nuevo en Meta), se toma el nuevo.
 */
export async function getInstagramAccess(): Promise<{ token: string; userId: string }> {
    const envToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || null;
    const account = await loadAccount();

    let token = account?.accessToken ?? null;
    const envChanged = envToken !== null && account?.envTokenFingerprint !== fingerprint(envToken);
    if (envChanged || !token) token = envToken;
    if (!token) throw new BusinessError("Instagram no está conectado: falta la variable INSTAGRAM_ACCESS_TOKEN.", 400);

    let userId = (envChanged ? null : account?.userId) || process.env.INSTAGRAM_USER_ID?.trim() || null;
    let username = envChanged ? null : (account?.username ?? null);
    if (!userId || !username) {
        const me = await getInstagramMe(token);
        userId = userId || me.user_id;
        username = me.username;
    }

    if (envChanged || token !== account?.accessToken || userId !== account?.userId || username !== account?.username) {
        await InstagramAccountModel.updateOne(
            { _id: ACCOUNT_ID },
            {
                $set: {
                    accessToken: token,
                    userId,
                    username,
                    ...(envChanged && envToken
                        ? { envTokenFingerprint: fingerprint(envToken), tokenExpiresAt: null, tokenRefreshedAt: null }
                        : {}),
                },
            },
            { upsert: true },
        );
    }
    return { token, userId };
}

/** Guarda el último error de la API (se muestra en el admin) */
export async function recordInstagramError(error: unknown): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    await connectDB();
    await InstagramAccountModel.updateOne(
        { _id: ACCOUNT_ID },
        { $set: { lastError: message.slice(0, 500), lastErrorAt: new Date() } },
        { upsert: true },
    );
}

export async function clearInstagramError(): Promise<void> {
    await connectDB();
    await InstagramAccountModel.updateOne({ _id: ACCOUNT_ID }, { $set: { lastError: null, lastErrorAt: null } });
}

/** Renueva el token si pasó una semana desde la última vez (o `force`). Lo llama el cron. */
export async function refreshInstagramTokenIfNeeded({ force = false } = {}): Promise<"refreshed" | "not_needed"> {
    const { token } = await getInstagramAccess();
    const account = await loadAccount();
    const last = account?.tokenRefreshedAt?.getTime() ?? 0;
    if (!force && Date.now() - last < REFRESH_EVERY_MS) return "not_needed";

    const { accessToken, expiresIn } = await refreshInstagramToken(token);
    await InstagramAccountModel.updateOne(
        { _id: ACCOUNT_ID },
        {
            $set: {
                accessToken,
                tokenExpiresAt: new Date(Date.now() + expiresIn * 1000),
                tokenRefreshedAt: new Date(),
                lastError: null,
                lastErrorAt: null,
            },
        },
    );
    return "refreshed";
}

/** Estado de la conexión para el admin (sin el token) */
export async function getInstagramStatus(): Promise<InstagramConnectionStatus> {
    const account = await loadAccount();
    return {
        configured: Boolean(process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || account?.accessToken),
        username: account?.username ?? null,
        tokenExpiresAt: account?.tokenExpiresAt?.toISOString() ?? null,
        tokenRefreshedAt: account?.tokenRefreshedAt?.toISOString() ?? null,
        lastError: account?.lastError ?? null,
        lastErrorAt: account?.lastErrorAt?.toISOString() ?? null,
    };
}
