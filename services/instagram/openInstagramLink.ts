import { connectDB } from "@/lib/mongodb";
import { InstagramLinkModel } from "@/models/InstagramLink";
import { isValidLinkCode } from "@/lib/instagram/shortLinks";

/**
 * Destino de un link corto de Instagram (sin UTM) o null si no existe. Con `countClick` suma el
 * clic; las vistas previas de Instagram y otros bots no cuentan.
 */
export async function openInstagramLink(code: string, countClick: boolean): Promise<string | null> {
    if (!isValidLinkCode(code)) return null;
    await connectDB();
    const now = new Date();
    const link = countClick
        ? await InstagramLinkModel.findOneAndUpdate(
              { code },
              { $inc: { clicks: 1 }, $min: { firstClickAt: now }, $set: { lastClickAt: now } },
              { projection: { targetPath: 1 } },
          ).lean<{ targetPath: string } | null>()
        : await InstagramLinkModel.findOne({ code }, { targetPath: 1 }).lean<{ targetPath: string } | null>();
    return link?.targetPath ?? null;
}
