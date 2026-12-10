import { createHash } from "node:crypto";
import { connectDB } from "@/lib/mongodb";
import { BusinessError } from "@/lib/errors/BusinessError";
import { InstagramAccountModel } from "@/models/InstagramAccount";
import {
    getAssignedInstagramAccounts,
    subscribeAccountToWebhook,
    type InstagramAccountRef,
} from "@/lib/instagram/graph";
import { permissionHelp } from "@/lib/instagram/insights";
import type { InstagramConnectionStatus } from "@/types/shared/instagram";

const ACCOUNT_ID = "instagram";
const NOT_CONFIGURED = "Instagram no está conectado: falta la variable INSTAGRAM_ACCESS_TOKEN.";

interface AccountDoc {
    envTokenFingerprint?: string | null;
    userId?: string | null;
    username?: string | null;
    verifiedAt?: Date | null;
    webhookSubscribedAt?: Date | null;
    lastError?: string | null;
    lastErrorAt?: Date | null;
}

const fingerprint = (token: string) => createHash("sha256").update(token).digest("hex");
const configuredToken = () => process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || null;
const preferredUserId = () => process.env.INSTAGRAM_USER_ID?.trim() || null;

async function loadAccount(): Promise<AccountDoc | null> {
    await connectDB();
    return InstagramAccountModel.findById(ACCOUNT_ID).select("+envTokenFingerprint").lean<AccountDoc>();
}

/**
 * Elige la cuenta donde publicar entre las asignadas al token: la de INSTAGRAM_USER_ID si está,
 * o la única asignada. Con varias y sin la variable, no adivina.
 */
export function pickInstagramAccount(accounts: InstagramAccountRef[], preferredId?: string | null): InstagramAccountRef {
    if (!accounts.length) {
        throw new BusinessError(
            "El token no tiene ninguna cuenta de Instagram asignada: revisá la configuración de la app en Meta.",
            400,
        );
    }
    if (preferredId) {
        const match = accounts.find((a) => a.id === preferredId);
        if (!match) throw new BusinessError("La cuenta de INSTAGRAM_USER_ID no está asignada al token.", 400);
        return match;
    }
    if (accounts.length > 1) {
        throw new BusinessError(
            `El token tiene varias cuentas asignadas (${accounts.map((a) => `@${a.username}`).join(", ")}): ` +
                "indicá cuál usar con INSTAGRAM_USER_ID.",
            400,
        );
    }
    return accounts[0];
}

/** Consulta a Meta qué cuenta corresponde al token y la guarda (el token no se guarda). */
async function resolveAccount(token: string): Promise<string> {
    const account = pickInstagramAccount(await getAssignedInstagramAccounts(token), preferredUserId());
    await InstagramAccountModel.updateOne(
        { _id: ACCOUNT_ID },
        {
            $set: {
                envTokenFingerprint: fingerprint(token),
                userId: account.id,
                username: account.username,
                verifiedAt: new Date(),
            },
        },
        { upsert: true },
    );
    return account.id;
}

/**
 * Token y cuenta para llamar a la API. El token es el de INSTAGRAM_ACCESS_TOKEN (usuario del
 * sistema, no vence); la cuenta se averigua una vez y otra vez si cambia el token o INSTAGRAM_USER_ID.
 */
export async function getInstagramAccess(): Promise<{ token: string; userId: string }> {
    const token = configuredToken();
    if (!token) throw new BusinessError(NOT_CONFIGURED, 400);

    const account = await loadAccount();
    const preferred = preferredUserId();
    if (
        account?.userId &&
        account.envTokenFingerprint === fingerprint(token) &&
        (!preferred || preferred === account.userId)
    ) {
        return { token, userId: account.userId };
    }
    return { token, userId: await resolveAccount(token) };
}

/** Verifica la conexión ahora (botón del admin): vuelve a consultar la cuenta y limpia el error. */
export async function verifyInstagramConnection(): Promise<void> {
    const token = configuredToken();
    if (!token) throw new BusinessError(NOT_CONFIGURED, 400);
    await resolveAccount(token);
    await clearInstagramError();
}

/**
 * Suscribe la cuenta a los avisos del webhook de la app: comentarios y mensajes (respuestas a
 * historias). Meta lo pide una vez por cuenta, además de configurar la URL del webhook en la app.
 * Si Meta no acepta los mensajes (falta el permiso), se suscribe sólo a los comentarios y devuelve
 * el aviso.
 */
export async function subscribeInstagramWebhook(): Promise<{ warning: string | null }> {
    const { token, userId } = await getInstagramAccess();
    let warning: string | null = null;
    try {
        await subscribeAccountToWebhook(token, userId, ["comments", "messages"]);
    } catch (error) {
        await subscribeAccountToWebhook(token, userId, ["comments"]);
        warning = `Quedó suscripta sólo a los comentarios: Meta no aceptó los mensajes (${
            error instanceof Error ? error.message : String(error)
        }). ${permissionHelp("instagram_manage_messages")}`;
    }
    await InstagramAccountModel.updateOne(
        { _id: ACCOUNT_ID },
        { $set: { webhookSubscribedAt: new Date(), lastError: null, lastErrorAt: null } },
    );
    return { warning };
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

/** Estado de la conexión para el admin (sin el token) */
export async function getInstagramStatus(): Promise<InstagramConnectionStatus> {
    const account = await loadAccount();
    const token = configuredToken();
    // Si el token cambió, la cuenta guardada puede no ser la suya: se muestra como sin verificar
    const current = Boolean(token && account?.envTokenFingerprint === fingerprint(token));
    return {
        configured: Boolean(token),
        username: current ? (account?.username ?? null) : null,
        verifiedAt: current ? (account?.verifiedAt?.toISOString() ?? null) : null,
        webhookSubscribedAt: current ? (account?.webhookSubscribedAt?.toISOString() ?? null) : null,
        webhookConfigured: Boolean(
            process.env.INSTAGRAM_APP_SECRET?.trim() && process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN?.trim(),
        ),
        lastError: account?.lastError ?? null,
        lastErrorAt: account?.lastErrorAt?.toISOString() ?? null,
    };
}
