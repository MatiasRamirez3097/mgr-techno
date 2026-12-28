import type { HeroSlideInput } from "@/lib/validators/heroSlideSchema";

// Banners con los que se inicializa la colección la primera vez (antes estaban
// hardcodeados en HeroCarousel, sin el de "3 cuotas sin interés"). Después se
// editan desde /admin/hero.
export const DEFAULT_HERO_SLIDES: HeroSlideInput[] = [
    {
        image: "https://res.cloudinary.com/dunvoi8mr/image/upload/v1780436851/banner1_xaiuk2.jpg",
        title: "Componentes de PC",
        subtitle: "Las mejores marcas al mejor precio",
        ctaLabel: "Ver productos",
        href: "/productos/categoria/componentes-de-pc",
        openInNewTab: false,
        order: 10,
        active: true,
    },
    {
        image: "https://res.cloudinary.com/dunvoi8mr/image/upload/v1780436487/Mesa_de_trabajo_3_nhiiih.jpg",
        title: "Ofertas imperdibles",
        subtitle: "Descuentos en periféricos y más",
        ctaLabel: "Ver ofertas",
        href: "/productos/ofertas",
        openInNewTab: false,
        order: 20,
        active: true,
    },
    {
        image: "https://res.cloudinary.com/dunvoi8mr/image/upload/v1780436401/Mesa_de_trabajo_2_svrdnb.jpg",
        title: "Refrigeración",
        subtitle: "Mantené tu equipo al límite",
        ctaLabel: "Explorar",
        href: "/productos/categoria/refrigeracion",
        openInNewTab: false,
        order: 30,
        active: true,
    },
];

// Página de la promo "3 cuotas sin interés al precio de contado". Un banner que
// apunta acá se oculta en la home mientras no haya productos con la promo vigente.
export const INSTALLMENT_PROMO_PATH = "/productos/cuotas-sin-interes";

export const isInstallmentPromoHref = (href: string) =>
    href.trim().split(/[?#]/)[0].replace(/\/+$/, "").endsWith(INSTALLMENT_PROMO_PATH);

// Textos sugeridos para el banner de la promo (la imagen la sube el admin)
export const INSTALLMENT_PROMO_SLIDE_TEMPLATE = {
    title: "3 cuotas sin interés",
    subtitle: "Al mismo precio que en efectivo, con tarjeta de crédito",
    ctaLabel: "Ver productos",
    href: INSTALLMENT_PROMO_PATH,
};
