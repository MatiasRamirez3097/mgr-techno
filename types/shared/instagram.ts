export interface InstagramCategoryHashtags {
    categoryId: string;
    hashtags: string[];
}

export interface InstagramSettingsDTO {
    // Palabra que la gente comenta para recibir el link por DM
    keyword: string;
    // Plantillas con marcadores: {nombre}, {marca}, {precio}, {precio_anterior}, {descuento},
    // {palabra}, {hashtags}; la de ofertas del día, además {productos} y {cantidad}
    productCaptionTemplate: string;
    dailyDealCaptionTemplate: string;
    defaultHashtags: string[];
    // Hashtags propios de una categoría (también valen para sus subcategorías)
    categoryHashtags: InstagramCategoryHashtags[];
    // Agregar el hashtag de la marca del producto (después de los generales)
    brandHashtags: boolean;
    autoPublishDailyDeals: boolean;
    // Historias de las ofertas del día programadas: hora de inicio (HH:mm, Argentina) e intervalo
    autoPublishDailyDealStories: boolean;
    storiesStartTime: string;
    storiesIntervalMinutes: number;
    // Respuesta a quien comenta la palabra. Marcadores: {usuario}; en el DM de un producto,
    // {nombre} y {link}; en el de las ofertas del día, {productos}, {cantidad} y {link_ofertas}
    autoReplyEnabled: boolean;
    dmProductTemplate: string;
    dmDailyDealTemplate: string;
    // Vacío: no se responde en público
    publicReplyTemplate: string;
}

export interface InstagramCommentReplyDTO {
    id: string;
    username: string;
    source: "comment" | "story_reply";
    text: string;
    status: "processing" | "sent" | "skipped" | "failed";
    reason: string | null;
    publicReplyError: string | null;
    createdAt: string;
}

export interface InstagramConnectionStatus {
    // Está cargada la variable INSTAGRAM_ACCESS_TOKEN
    configured: boolean;
    username: string | null;
    // Última vez que se consultó a Meta qué cuenta corresponde al token
    verifiedAt: string | null;
    // Cuenta suscripta a los avisos de comentarios (para responder por DM)
    webhookSubscribedAt: string | null;
    // Están cargadas las variables del webhook (App Secret y token de verificación)
    webhookConfigured: boolean;
    lastError: string | null;
    lastErrorAt: string | null;
}

export type InstagramPostKind = "product" | "daily_deal";

export interface InstagramDraft {
    kind: InstagramPostKind;
    productIds: string[];
    productNames: string[];
    caption: string;
    // Vistas previas de las imágenes (rutas del admin)
    previewImageUrls: string[];
    // Ya se publicó el carrusel de esta tanda de ofertas (las historias no cuentan)
    alreadyPublished: boolean;
    // Ofertas del día: si las historias de hoy ya están programadas o publicadas, y el intervalo
    storiesScheduled?: boolean;
    storiesIntervalMinutes?: number;
}

export interface InstagramPostDTO {
    id: string;
    mediaId: string;
    permalink: string | null;
    kind: InstagramPostKind;
    // "story": historia de un producto (24 h, se responde por DM)
    format: "post" | "story";
    productNames: string[];
    dealDate: string | null;
    caption: string;
    keyword: string;
    publishedBy: string | null;
    publishedAt: string;
}

export interface InstagramInsightsDTO {
    reach: number | null;
    views: number | null;
    saved: number | null;
    shares: number | null;
    likes: number | null;
    comments: number | null;
}

/** Embudo propio de un post: comentarios con la palabra → DMs → links abiertos → pedidos */
export interface InstagramFunnelDTO {
    requests: number;
    dmsSent: number;
    // DMs en los que se abrió al menos un link
    openedBy: number;
    clicks: number;
    // Pedidos web no cancelados hechos después de abrir un link
    orders: number;
    revenue: number;
}

export interface InstagramPostMetricsDTO {
    post: InstagramPostDTO;
    insights: InstagramInsightsDTO | null;
    insightsUpdatedAt: string | null;
    insightsError: string | null;
    funnel: InstagramFunnelDTO;
}

export interface InstagramAttributedOrderDTO {
    id: string;
    createdAt: string;
    customerName: string;
    total: number;
    status: string;
    paymentStatus: string;
    // Producto del link que abrió (null = link a todas las ofertas del día)
    productName: string | null;
    username: string;
    postKind: InstagramPostKind | null;
}

export interface InstagramMetricsReport {
    days: number;
    posts: InstagramPostMetricsDTO[];
    totals: InstagramFunnelDTO;
    totalInsights: InstagramInsightsDTO;
    orders: InstagramAttributedOrderDTO[];
    // Falta el permiso de Insights (sólo hay me gusta y comentarios)
    missingInsightsPermission: boolean;
    lastInsightsUpdate: string | null;
}

/** Historia de una oferta del día programada (panel) */
export interface InstagramStoryQueueItemDTO {
    id: string;
    productName: string;
    scheduledAt: string;
    status: "pending" | "publishing" | "published" | "failed" | "cancelled";
    // La programó el cron (si no, un admin a mano)
    auto: boolean;
    error: string | null;
    publishedAt: string | null;
}
