import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { InstagramLinkModel } from "@/models/InstagramLink";
import { generateLinkCode, shortLink } from "@/lib/instagram/shortLinks";

export interface LinkTarget {
    targetPath: string;
    productId: string | null;
}

interface LinkOwner {
    postId: Types.ObjectId | string;
    commentId: string;
    fromId: string | null;
    username: string;
}

const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === 11000;

/** Crea un link corto por destino para el DM de un comentario; devuelve las URLs en el mismo orden. */
export async function createInstagramLinks(owner: LinkOwner, targets: LinkTarget[]): Promise<string[]> {
    await connectDB();
    const urls: string[] = [];
    for (const target of targets) {
        // Con 57^7 combinaciones un choque es casi imposible, pero si pasa se prueba otro código
        for (let attempt = 0; ; attempt++) {
            const code = generateLinkCode();
            try {
                await InstagramLinkModel.create({
                    code,
                    targetPath: target.targetPath,
                    product: target.productId,
                    post: owner.postId,
                    commentId: owner.commentId,
                    fromId: owner.fromId,
                    username: owner.username,
                });
                urls.push(shortLink(code));
                break;
            } catch (error) {
                if (!isDuplicateKey(error) || attempt >= 4) throw error;
            }
        }
    }
    return urls;
}
