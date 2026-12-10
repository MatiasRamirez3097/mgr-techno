import type { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { InstagramPostModel } from "@/models/InstagramPost";
import { InstagramCommentReplyModel } from "@/models/InstagramCommentReply";
import { InstagramLinkModel } from "@/models/InstagramLink";
import { OrderModel } from "@/models/Order";
import { ProductModel } from "@/models/Product";
import { EMPTY_FUNNEL, sumFunnels, sumInsight, type FunnelCounts, type PostInsights } from "@/lib/instagram/insights";
import type {
    InstagramAttributedOrderDTO,
    InstagramMetricsReport,
    InstagramPostKind,
} from "@/types/shared/instagram";
import { mapInstagramPost, type InstagramPostDoc } from "./mapInstagramPost";

// Pedidos que no cuentan como venta
const NOT_SOLD = ["cancelled", "failed", "refunded"];
const MAX_POSTS = 100;
const MAX_ORDERS = 30;

interface PostLean extends InstagramPostDoc {
    insights?: PostInsights | null;
    insightsUpdatedAt?: Date | null;
    insightsError?: string | null;
}

interface OrderLean {
    _id: Types.ObjectId;
    createdAt: Date;
    billing?: { firstName?: string; lastName?: string };
    total: number;
    status: string;
    paymentStatus: string;
    instagram: { link: Types.ObjectId; post: Types.ObjectId; product?: Types.ObjectId | null };
}

const byId = <T extends { _id: unknown }>(rows: T[]) => new Map(rows.map((r) => [String(r._id), r]));

/**
 * Métricas de los posts publicados en los últimos `days` días. Lo de cada post (Insights, DMs,
 * clics y ventas) es desde que se publicó hasta hoy.
 */
export async function getInstagramMetrics(days: number): Promise<InstagramMetricsReport> {
    await connectDB();
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const posts = await InstagramPostModel.find({ publishedAt: { $gte: since } })
        .sort({ publishedAt: -1 })
        .limit(MAX_POSTS)
        .lean<PostLean[]>();
    const postIds = posts.map((p) => p._id);

    const [replies, links, sales, products] = await Promise.all([
        // Sólo los comentarios con la palabra quedan asociados al post
        InstagramCommentReplyModel.aggregate<{ _id: Types.ObjectId; requests: number; dmsSent: number }>([
            { $match: { post: { $in: postIds } } },
            {
                $group: {
                    _id: "$post",
                    requests: { $sum: 1 },
                    dmsSent: { $sum: { $cond: [{ $eq: ["$status", "sent"] }, 1, 0] } },
                },
            },
        ]),
        InstagramLinkModel.aggregate<{ _id: Types.ObjectId; clicks: number; opened: string[] }>([
            { $match: { post: { $in: postIds } } },
            {
                $group: {
                    _id: "$post",
                    clicks: { $sum: "$clicks" },
                    opened: { $addToSet: { $cond: [{ $gt: ["$clicks", 0] }, "$commentId", "$$REMOVE"] } },
                },
            },
        ]),
        OrderModel.aggregate<{ _id: Types.ObjectId; orders: number; revenue: number }>([
            { $match: { "instagram.post": { $in: postIds }, status: { $nin: NOT_SOLD } } },
            { $group: { _id: "$instagram.post", orders: { $sum: 1 }, revenue: { $sum: "$total" } } },
        ]),
        ProductModel.find({ _id: { $in: [...new Set(posts.flatMap((p) => p.productIds.map(String)))] } }, { name: 1 })
            .lean<{ _id: Types.ObjectId; name: string }[]>(),
    ]);

    const names = new Map(products.map((p) => [String(p._id), p.name]));
    const repliesBy = byId(replies);
    const linksBy = byId(links);
    const salesBy = byId(sales);

    const rows = posts.map((post) => {
        const id = String(post._id);
        const funnel: FunnelCounts = {
            ...EMPTY_FUNNEL,
            requests: repliesBy.get(id)?.requests ?? 0,
            dmsSent: repliesBy.get(id)?.dmsSent ?? 0,
            clicks: linksBy.get(id)?.clicks ?? 0,
            openedBy: linksBy.get(id)?.opened.length ?? 0,
            orders: salesBy.get(id)?.orders ?? 0,
            revenue: salesBy.get(id)?.revenue ?? 0,
        };
        return {
            post: mapInstagramPost(post, names),
            insights: post.insights ?? null,
            insightsUpdatedAt: post.insightsUpdatedAt ? new Date(post.insightsUpdatedAt).toISOString() : null,
            insightsError: post.insightsError ?? null,
            funnel,
        };
    });

    const withInsights = rows.flatMap((r) => (r.insights ? [r.insights] : []));
    const lastUpdate = rows.reduce<string | null>(
        (max, r) => (r.insightsUpdatedAt && (!max || r.insightsUpdatedAt > max) ? r.insightsUpdatedAt : max),
        null,
    );

    return {
        days,
        posts: rows,
        totals: sumFunnels(rows.map((r) => r.funnel)),
        totalInsights: {
            reach: sumInsight(withInsights, "reach"),
            views: sumInsight(withInsights, "views"),
            saved: sumInsight(withInsights, "saved"),
            shares: sumInsight(withInsights, "shares"),
            likes: sumInsight(withInsights, "likes"),
            comments: sumInsight(withInsights, "comments"),
        },
        orders: await listAttributedOrders(since),
        missingInsightsPermission: rows.some((r) => r.insightsError === "Falta el permiso de Insights"),
        lastInsightsUpdate: lastUpdate,
    };
}

/** Últimos pedidos que vinieron de un link de Instagram (incluye los cancelados, marcados por estado) */
async function listAttributedOrders(since: Date): Promise<InstagramAttributedOrderDTO[]> {
    const orders = await OrderModel.find(
        { instagram: { $exists: true }, createdAt: { $gte: since } },
        { createdAt: 1, billing: 1, total: 1, status: 1, paymentStatus: 1, instagram: 1 },
    )
        .sort({ createdAt: -1 })
        .limit(MAX_ORDERS)
        .lean<OrderLean[]>();
    if (orders.length === 0) return [];

    const [links, products, posts] = await Promise.all([
        InstagramLinkModel.find({ _id: { $in: orders.map((o) => o.instagram.link) } }, { username: 1 }).lean<
            { _id: Types.ObjectId; username?: string }[]
        >(),
        ProductModel.find({ _id: { $in: orders.flatMap((o) => (o.instagram.product ? [o.instagram.product] : [])) } }, {
            name: 1,
        }).lean<{ _id: Types.ObjectId; name: string }[]>(),
        InstagramPostModel.find({ _id: { $in: orders.map((o) => o.instagram.post) } }, { kind: 1 }).lean<
            { _id: Types.ObjectId; kind: InstagramPostKind }[]
        >(),
    ]);
    const linksBy = byId(links);
    const productsBy = byId(products);
    const postsBy = byId(posts);

    return orders.map((o) => ({
        id: String(o._id),
        createdAt: new Date(o.createdAt).toISOString(),
        customerName: [o.billing?.firstName, o.billing?.lastName].filter(Boolean).join(" ") || "—",
        total: o.total,
        status: o.status,
        paymentStatus: o.paymentStatus,
        productName: o.instagram.product ? (productsBy.get(String(o.instagram.product))?.name ?? null) : null,
        username: linksBy.get(String(o.instagram.link))?.username ?? "",
        postKind: postsBy.get(String(o.instagram.post))?.kind ?? null,
    }));
}
