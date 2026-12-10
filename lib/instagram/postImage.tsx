import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatArs } from "./caption";

/** Tamaño de los posts: 4:5 vertical, el que más ocupa en el feed */
export const POST_IMAGE_SIZE = { width: 1080, height: 1350 };
/** Historias: 9:16. Arriba y abajo Instagram tapa ~250 px (barra de progreso, usuario y "Enviar mensaje") */
export const STORY_IMAGE_SIZE = { width: 1080, height: 1920 };

// Medidas que cambian entre post y historia
const LAYOUT = {
    post: { size: POST_IMAGE_SIZE, padding: "56px 56px 56px 56px", photoHeight: 700, photoSize: 660 },
    story: { size: STORY_IMAGE_SIZE, padding: "230px 64px 300px 64px", photoHeight: 860, photoSize: 800 },
} as const;

const BRAND = "#d06823";

// Inter (SIL Open Font License, assets/fonts/OFL-Inter.txt), subconjunto latino: incluye tildes y ñ.
// Se lee una vez por instancia; next.config.ts la incluye en las funciones que generan imágenes.
const FONT_WEIGHTS = [400, 600, 800] as const;
let fontsPromise: Promise<{ name: string; data: Buffer; weight: (typeof FONT_WEIGHTS)[number]; style: "normal" }[]> | null =
    null;

function loadFonts() {
    fontsPromise ??= Promise.all(
        FONT_WEIGHTS.map(async (weight) => ({
            name: "Inter",
            data: await readFile(join(process.cwd(), "assets/fonts", `inter-latin-${weight}-normal.woff`)),
            weight,
            style: "normal" as const,
        })),
    ).catch((error) => {
        // Sin las fuentes se usa la del generador (sin negritas) en vez de fallar
        console.warn("No se pudieron leer las fuentes de las imágenes de Instagram:", error);
        fontsPromise = null;
        return [];
    });
    return fontsPromise;
}

export interface PostImageInput {
    name: string;
    brand?: string | null;
    // Precio en efectivo (con la oferta, si tiene)
    price: number;
    // Precio normal, si está en oferta
    regularPrice: number | null;
    imageUrl: string | null;
    variant: "product" | "daily_deal";
    keyword: string;
    // "story": 9:16 y el llamado a la acción es responder la historia (la API no permite stickers)
    format?: "post" | "story";
}

/**
 * Foto del producto para la imagen: JPEG cuadrado con fondo blanco (el generador no lee WebP).
 * Sólo transforma las imágenes de Cloudinary; las demás se usan tal cual.
 */
export function productPhotoUrl(url: string | null | undefined): string | null {
    if (!url) return null;
    if (url.includes("/image/upload/")) {
        return url.replace("/image/upload/", "/image/upload/f_jpg,q_85,w_900,h_900,c_pad,b_white/");
    }
    return url;
}

function PostImage({ input, withPhoto }: { input: PostImageInput; withPhoto: boolean }) {
    const discount =
        input.regularPrice && input.regularPrice > input.price
            ? Math.round(((input.regularPrice - input.price) / input.regularPrice) * 100)
            : 0;
    const name = input.name.length > 90 ? `${input.name.slice(0, 87)}…` : input.name;
    const photo = withPhoto ? productPhotoUrl(input.imageUrl) : null;
    const format = input.format ?? "post";
    const layout = LAYOUT[format];

    return (
        <div
            style={{
                width: "100%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#0b0f17",
                color: "white",
                padding: layout.padding,
                fontFamily: "Inter",
            }}
        >
            {/* Encabezado */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>
                    <span>MGR</span>
                    <span style={{ color: BRAND }}>TECHNO</span>
                </div>
                {input.variant === "daily_deal" ? (
                    <div
                        style={{
                            display: "flex",
                            backgroundColor: BRAND,
                            borderRadius: 999,
                            padding: "12px 28px",
                            fontSize: 32,
                            fontWeight: 700,
                        }}
                    >
                        ⚡ OFERTA DEL DÍA
                    </div>
                ) : discount > 0 ? (
                    <div
                        style={{
                            display: "flex",
                            backgroundColor: BRAND,
                            borderRadius: 999,
                            padding: "12px 28px",
                            fontSize: 32,
                            fontWeight: 700,
                        }}
                    >
                        OFERTA
                    </div>
                ) : null}
            </div>

            {/* Foto */}
            <div
                style={{
                    marginTop: 40,
                    height: layout.photoHeight,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: "white",
                    borderRadius: 36,
                    overflow: "hidden",
                    position: "relative",
                }}
            >
                {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} width={layout.photoSize} height={layout.photoSize} style={{ objectFit: "contain" }} alt="" />
                ) : (
                    <div style={{ display: "flex", fontSize: 40, color: "#9ca3af" }}>MGR TECHNO</div>
                )}
                {discount > 0 && (
                    <div
                        style={{
                            position: "absolute",
                            top: 28,
                            right: 28,
                            display: "flex",
                            backgroundColor: BRAND,
                            color: "white",
                            borderRadius: 24,
                            padding: "14px 24px",
                            fontSize: 52,
                            fontWeight: 800,
                        }}
                    >
                        -{discount}%
                    </div>
                )}
            </div>

            {/* Nombre y precio */}
            <div style={{ marginTop: 36, display: "flex", flexDirection: "column", flexGrow: 1 }}>
                {input.brand && (
                    <div style={{ display: "flex", fontSize: 28, color: "#9ca3af", textTransform: "uppercase" }}>
                        {input.brand}
                    </div>
                )}
                <div style={{ display: "flex", fontSize: 42, fontWeight: 600, lineHeight: 1.2, marginTop: 6 }}>
                    {name}
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", marginTop: 20 }}>
                    <div style={{ display: "flex", fontSize: 84, fontWeight: 800, letterSpacing: -2 }}>
                        {formatArs(input.price)}
                    </div>
                    {discount > 0 && input.regularPrice && (
                        <div
                            style={{
                                display: "flex",
                                fontSize: 40,
                                color: "#6b7280",
                                textDecoration: "line-through",
                                marginLeft: 24,
                                marginBottom: 14,
                            }}
                        >
                            {formatArs(input.regularPrice)}
                        </div>
                    )}
                </div>
            </div>

            {/* Llamado a la acción */}
            <div
                style={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    backgroundColor: "#111827",
                    border: `3px solid ${BRAND}`,
                    borderRadius: 28,
                    padding: "22px 0",
                    fontSize: 38,
                    fontWeight: 700,
                }}
            >
                {format === "story" ? (
                    <>
                        💬 Respondé&nbsp;<span style={{ color: BRAND }}>{input.keyword}</span>&nbsp;y te mandamos el link
                    </>
                ) : (
                    <>
                        💬 Comentá&nbsp;<span style={{ color: BRAND }}>{input.keyword}</span>&nbsp;y te mandamos el link
                    </>
                )}
            </div>
        </div>
    );
}

/**
 * Genera la imagen PNG del post. Si la foto del producto no se puede leer, la arma sin foto en
 * vez de fallar.
 */
export async function renderPostImage(input: PostImageInput): Promise<Buffer> {
    const fonts = await loadFonts();
    const render = async (withPhoto: boolean) => {
        const response = new ImageResponse(<PostImage input={input} withPhoto={withPhoto} />, {
            ...LAYOUT[input.format ?? "post"].size,
            ...(fonts.length > 0 ? { fonts } : {}),
        });
        return Buffer.from(await response.arrayBuffer());
    };
    if (!input.imageUrl) return render(false);
    try {
        return await render(true);
    } catch (error) {
        console.warn("No se pudo usar la foto del producto en la imagen de Instagram:", error);
        return render(false);
    }
}
