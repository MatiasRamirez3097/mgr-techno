import { after, NextRequest, NextResponse } from "next/server";
import { isValidMetaSignature, parseCommentEvents, parseStoryReplyEvents } from "@/lib/instagram/commentReply";
import { handleInstagramComment, handleInstagramStoryReply } from "@/services/instagram/handleInstagramComment";

// Responder un comentario son unas pocas llamadas a Meta; el procesamiento sigue después de contestar
export const maxDuration = 60;

/**
 * Verificación del webhook al configurarlo en la app de Meta: devuelve hub.challenge si el token
 * coincide con INSTAGRAM_WEBHOOK_VERIFY_TOKEN.
 */
export async function GET(req: NextRequest) {
    const params = req.nextUrl.searchParams;
    const expected = process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN?.trim();
    if (
        expected &&
        params.get("hub.mode") === "subscribe" &&
        params.get("hub.verify_token") === expected
    ) {
        return new Response(params.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
    }
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
}

/**
 * Avisos de Meta (comentarios nuevos y mensajes: respuestas a historias). Se valida la firma con el App Secret
 * (INSTAGRAM_APP_SECRET), se contesta 200 enseguida y los comentarios se procesan después.
 */
export async function POST(req: NextRequest) {
    const appSecret = process.env.INSTAGRAM_APP_SECRET?.trim();
    if (!appSecret) {
        console.error("Webhook de Instagram: falta INSTAGRAM_APP_SECRET");
        return NextResponse.json({ error: "No configurado" }, { status: 503 });
    }

    const rawBody = await req.text();
    if (!isValidMetaSignature(rawBody, req.headers.get("x-hub-signature-256"), appSecret)) {
        return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
    }

    let payload: unknown;
    try {
        payload = JSON.parse(rawBody);
    } catch {
        return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
    }

    const comments = parseCommentEvents(payload);
    const storyReplies = parseStoryReplyEvents(payload);
    if (comments.length > 0 || storyReplies.length > 0) {
        const logError = (what: string) => (error: unknown) =>
            console.error(`Error respondiendo ${what} de Instagram:`, error instanceof Error ? error.message : error);
        after(async () => {
            for (const event of comments) {
                await handleInstagramComment(event).catch(logError(`el comentario ${event.commentId}`));
            }
            for (const event of storyReplies) {
                await handleInstagramStoryReply(event).catch(logError(`la respuesta a la historia ${event.storyId}`));
            }
        });
    }
    return NextResponse.json({ received: true });
}
