import { NextRequest, NextResponse } from "next/server";
import { buildInstagramDraft } from "@/services/instagram/buildInstagramDraft";
import { hasDailyDealStoriesToday } from "@/services/instagram/storyQueue";
import type { InstagramDraft } from "@/types/shared/instagram";
import { getAdminSession, instagramErrorResponse, unauthorized } from "../adminGuard";

// Borrador de un post: ?kind=product&productId=… o ?kind=daily_deal
export async function GET(req: NextRequest) {
    if (!(await getAdminSession())) return unauthorized();
    const kind = req.nextUrl.searchParams.get("kind");
    const productId = req.nextUrl.searchParams.get("productId") ?? undefined;
    if (kind !== "product" && kind !== "daily_deal") {
        return NextResponse.json({ error: "Tipo de publicación inválido" }, { status: 400 });
    }
    try {
        const draft = await buildInstagramDraft(kind, productId);
        const visibleProblem = draft.products.find((p) => !p.visible);
        const result: InstagramDraft & { warning: string | null } = {
            kind: draft.kind,
            productIds: draft.productIds,
            productNames: draft.productNames,
            caption: draft.caption,
            previewImageUrls: draft.previewImageUrls,
            alreadyPublished: draft.alreadyPublished,
            ...(kind === "daily_deal"
                ? {
                      storiesScheduled: await hasDailyDealStoriesToday(),
                      storiesIntervalMinutes: draft.settings.storiesIntervalMinutes,
                  }
                : {}),
            warning: visibleProblem
                ? `"${visibleProblem.name}" no está publicado o habilitado en la tienda: publicalo antes de subirlo a Instagram.`
                : null,
        };
        return NextResponse.json(result);
    } catch (error) {
        return instagramErrorResponse(error, "Error armando la publicación");
    }
}
