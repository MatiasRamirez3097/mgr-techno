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
    autoPublishDailyDeals: boolean;
}

export interface InstagramConnectionStatus {
    // Está cargada la variable INSTAGRAM_ACCESS_TOKEN
    configured: boolean;
    username: string | null;
    // Última vez que se consultó a Meta qué cuenta corresponde al token
    verifiedAt: string | null;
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
    // Ya hay una publicación de esta tanda de ofertas
    alreadyPublished: boolean;
}

export interface InstagramPostDTO {
    id: string;
    mediaId: string;
    permalink: string | null;
    kind: InstagramPostKind;
    productNames: string[];
    dealDate: string | null;
    caption: string;
    keyword: string;
    publishedBy: string | null;
    publishedAt: string;
}
