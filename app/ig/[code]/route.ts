import { NextRequest, NextResponse, userAgent } from "next/server";
import { ATTRIBUTION_COOKIE, ATTRIBUTION_DAYS, isValidLinkCode, linkDestination } from "@/lib/instagram/shortLinks";
import { openInstagramLink } from "@/services/instagram/openInstagramLink";

export const dynamic = "force-dynamic";

function redirectTo(req: NextRequest, path: string) {
    const res = NextResponse.redirect(new URL(path, req.url), 302);
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("X-Robots-Tag", "noindex");
    return res;
}

/**
 * Link corto de un DM de Instagram: suma el clic, deja la cookie de atribución (el pedido que se
 * haga en los próximos días queda asociado al post) y redirige al producto con las UTM.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/ig/[code]">) {
    const { code } = await ctx.params;
    const isPerson = !userAgent(req).isBot;
    let target: string | null = null;
    try {
        target = await openInstagramLink(code, isPerson);
    } catch (error) {
        console.error("Error abriendo un link de Instagram:", error instanceof Error ? error.message : error);
    }
    if (!target) return redirectTo(req, "/");

    const res = redirectTo(req, linkDestination(target));
    if (isPerson && isValidLinkCode(code)) {
        res.cookies.set(ATTRIBUTION_COOKIE, code, {
            maxAge: ATTRIBUTION_DAYS * 24 * 60 * 60,
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
        });
    }
    return res;
}

/** Algunos clientes revisan el link con HEAD antes de abrirlo: redirige sin contar el clic. */
export async function HEAD(req: NextRequest, ctx: RouteContext<"/ig/[code]">) {
    const { code } = await ctx.params;
    const target = await openInstagramLink(code, false).catch(() => null);
    return redirectTo(req, target ? linkDestination(target) : "/");
}
