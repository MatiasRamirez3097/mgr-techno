# MGR Techno — Documentación técnica y funcional

> Documento base para entender el sistema y ampliar funcionalidades.
> Verificado contra el código el 2026-10-22 (incluye las correcciones de la rama `fix/deuda-tecnica-12`). Donde el código tiene una incoherencia o un defecto, se indica como **⚠ Observación** y se concentra en la sección 12.
> Convenciones del código: nombres de variables y módulos en inglés; mensajes, comentarios y UI en español (Argentina).

## Índice
1. [Visión general](#1-visión-general)
2. [Requerimientos](#2-requerimientos)
3. [Arquitectura](#3-arquitectura)
4. [Modelo de datos (entidades)](#4-modelo-de-datos-entidades)
5. [Reglas de negocio transversales](#5-reglas-de-negocio-transversales)
6. [Flujos de trabajo](#6-flujos-de-trabajo)
7. [Referencia de la API](#7-referencia-de-la-api)
8. [Frontend: tienda y panel](#8-frontend-tienda-y-panel)
9. [Integraciones externas](#9-integraciones-externas)
10. [Configuración y despliegue](#10-configuración-y-despliegue)
11. [Guía para ampliar el sistema](#11-guía-para-ampliar-el-sistema)
12. [Deuda técnica y defectos conocidos](#12-deuda-técnica-y-defectos-conocidos)
13. [Glosario](#13-glosario)

---

## 1. Visión general

**MGR Techno** es un e-commerce de hardware y computación para Argentina (`mgrtechno.com.ar`) con un ERP liviano integrado. Reemplaza a un WooCommerce anterior: aún existen redirecciones 301 y rutas 410 para URLs viejas, y el campo `wooId` en categorías.

Dos grandes superficies:

| Superficie | Ruta | Usuarios | Propósito |
|---|---|---|---|
| Tienda pública | `app/(store)` | Clientes e invitados | Catálogo, carrito, checkout, cuenta |
| Panel de administración | `app/admin` | Rol `administrator` | Catálogo, pedidos, inventario, compras, presupuestos, facturación AFIP, comparador de distribuidores |

Más: feeds XML para comparadores de precios, webhooks de Mercado Pago y emisión de comprobantes fiscales.

### Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16.2 (App Router; `proxy.ts` reemplaza a `middleware.ts`), React 19, TypeScript 5 |
| Estilos | Tailwind CSS 4, `lucide-react` |
| Datos | MongoDB + Mongoose 9. Usa **transacciones** → requiere replica set / Atlas |
| Auth | next-auth 4 (Credentials: contraseña o magic link), sesión JWT |
| Cliente | Zustand (carrito en `localStorage`, clave `mgr-cart`) |
| Validación | Zod 4 |
| Pagos | SDK `mercadopago` (Checkout Pro + webhook) |
| Archivos | Cloudinary (imágenes de producto y PDFs de comprobantes) |
| PDF | Puppeteer (local) / `@sparticuz/chromium` + `puppeteer-core` (Vercel) |
| Email | Resend |
| Fiscal | AFIP: WSAA + WSFEv1 + Padrón (SOAP; firma CMS con `node-forge`) |
| Otros | Recharts (dashboard), TipTap (descripciones), Vercel Analytics, Meta Pixel |
| Deploy | Vercel, con proxy HTTP saliente opcional (`instrumentation.ts` + `undici`) |

> `AGENTS.md` advierte que esta versión de Next.js tiene cambios incompatibles: antes de escribir código de framework, leer `node_modules/next/dist/docs/`.

---

## 2. Requerimientos

### 2.1 Requerimientos funcionales

**Tienda**
- RF-01 Navegar catálogo por categoría (incluye descendientes), con filtros por atributos dinámicos, orden, paginación (16 por página) y búsqueda de texto.
- RF-02 Ver ficha de producto con galería, atributos, stock, precio (regular/oferta), combos y versión Outlet.
- RF-03 Carrito persistente en el navegador que no permite superar el stock disponible.
- RF-04 Cotizar envío por código postal (Andreani, Vía Cargo, envío local, retiro en local).
- RF-05 Comprar como invitado o logueado; el sistema crea cliente y usuario si no existen.
- RF-06 Pagar con Mercado Pago (redirección) o transferencia bancaria (instrucciones por email y pantalla de éxito).
- RF-07 Registro, login con contraseña, login por magic link, recuperación de contraseña.
- RF-08 "Mi cuenta": perfil, historial de pedidos, cambio de contraseña.
- RF-09 Páginas informativas y legales (cómo comprar, envíos, métodos de pago, cambios, FAQ, privacidad, términos).
- RF-10 Recibir emails transaccionales en cada hito del pedido.

**Administración**
- RF-20 CRUD de productos (simples y combos), edición/alta rápida, imágenes, descripción enriquecida, atributos por categoría, duplicar a Outlet, indicador de "salud" del producto.
- RF-21 CRUD de categorías (árbol) con definición de atributos filtrables heredables; CRUD de marcas.
- RF-22 Alta manual de pedidos (incluye "PC Armada" con componentes a medida), cambio de estado, registro/edición/eliminación de pagos parciales.
- RF-23 Asignar inventario (series o lotes) a pedidos pagados con sugerencia FIFO.
- RF-24 Compras a proveedores con recepción parcial/total, carga de series y fallas de Outlet.
- RF-25 Presupuestos con ítems internos, de distribuidor o manuales; PDF; conversión a pedido.
- RF-26 Comprobantes: recibo no fiscal, factura fiscal A/B con CAE de AFIP, notas de crédito/débito; PDF, descarga y envío por email.
- RF-27 Comparador de precios y stock en distribuidores (Elit, NewBytes, Invid y AIR), también usado para agregar ítems a presupuestos, con alertas de cambio de costo o de dólar en los ítems en USD.
- RF-28 Dashboard de ventas e ingresos.
- RF-29 Gestión de clientes y proveedores (autocompletado de proveedor desde el padrón AFIP).
- RF-31 Configurar desde el panel el recargo por pago con Mercado Pago (`/admin/settings`).

**Marketing / SEO**
- RF-30 Feeds XML (Google Merchant, HardGamers, BuscaHard, BestGaming), sitemap, robots, Schema.org, Meta Pixel.

### 2.2 Requerimientos no funcionales
- RNF-01 **Integridad de stock**: toda operación que mueva stock o cree/cancele pedidos es transaccional y no puede dejar `availableStock` negativo.
- RNF-02 **Autorización**: `/admin`, `/api/admin/*` y `/api/afip/*` sólo accesibles con `role === "administrator"`.
- RNF-03 **Confianza en el servidor**: precios, stock, IVA y descuentos de envío se recalculan en backend; el pago se confirma consultando a Mercado Pago, no por el body del webhook.
- RNF-04 **Serverless**: conexión a Mongo cacheada, pool de 10, timeout de selección 5 s; PDFs con Chromium empaquetado.
- RNF-05 **Rendimiento de catálogo**: caché con `unstable_cache` (tag `catalog-products`), ISR en home (12 h), feeds con `revalidate = 3600`, sitemap diario.
- RNF-06 **Cumplimiento fiscal AR**: IVA incluido en precios de venta, discriminado por alícuota (10,5 % / 21 %); factura A/B con CAE y QR AFIP.
- RNF-07 **Disponibilidad en migración**: redirecciones 301 desde URLs de WooCommerce y 410 para rutas de WordPress.
- RNF-08 **Secretos**: nunca en el repo; sólo variables de entorno (sección 10).

### 2.3 Requisitos de infraestructura
MongoDB con replica set (transacciones), cuenta Vercel, Cloudinary, Resend, Mercado Pago (access token), certificado y clave AFIP (en base64), credenciales Andreani y de distribuidores, webhook de Discord.

---

## 3. Arquitectura

### 3.1 Capas

```
Navegador ─► app/(store) | app/admin  (Server/Client Components)
                │
                ▼
        app/api/**/route.ts      HTTP: parseo, auth, status codes
                │
                ▼
        services/<dominio>/*.ts  Reglas de negocio, transacciones (1 función por archivo)
                │
                ▼
        models/*.ts              Esquemas Mongoose
        lib/mappers/*            Documento DB → DTO (types/shared)
        lib/validators/*         Esquemas Zod de entrada
```

- `types/backend/` = forma del documento en DB. `types/shared/` = DTO serializable que consumen front y back.
- Las páginas de servidor suelen llamar a servicios directamente (no pasan por `/api`).
- `proxy.ts` es el único punto de middleware (ver 3.2).

### 3.2 `proxy.ts`
Orden de evaluación:
1. **Rutas muertas** (`/cart-2`, `/my-account`, `/wp-admin`, `/wp-login.php`, `/wp-content`, `/xmlrpc.php`) → `410` + `X-Robots-Tag: noindex`.
2. **Mantenimiento**: si `MAINTENANCE_MODE === "true"`, reescribe lo público a `/mantenimiento` (excepto `/_next`, archivos con `.`, `/mantenimiento`, `/login`, `/api/auth/*` y rutas protegidas). El modo de uso normal se prende y se edita (textos, fecha de vuelta, WhatsApp) en `/admin/settings` (`StoreSettings.maintenance`): `app/(store)/layout.tsx` muestra el aviso en lugar de la tienda, salvo a administradores y en login, recuperación de contraseña y `/checkout/success`, y `/api/checkout` rechaza pedidos.
3. **Protección**: `/admin`, `/api/admin/*`, `/api/afip/*` → sin token `401`, rol distinto de `administrator` `403` (respuesta JSON, también para páginas `/admin`).
4. Matcher: todo excepto `/api/webhooks/*`.

### 3.3 Autenticación
- `lib/auth.ts`: bcrypt (costo 12), `getUserByEmail`, `generateVoucherToken` (HMAC-SHA256 del id de comprobante con `NEXTAUTH_SECRET`, 32 hex) para descargas públicas.
- `app/api/auth/[...nextauth]`: un único `CredentialsProvider` con dos modos:
  - **Contraseña**: `username` (email) + `password`.
  - **Magic link**: `magicToken` = JWT firmado con `NEXTAUTH_SECRET` (15 min) emitido por `POST /api/auth/magic-link`; se verifica en la página `/auth/verify`.
- El JWT/sesión lleva `customerId`, `billing`, `tipoDocumento`, `numeroDocumento`, `role`.
- Modelo: `User` (login) 1:1 `Customer` (datos de facturación). El rol por defecto es `customer`; los administradores se asignan manualmente en DB.

### 3.4 Convenciones de código
- Cada handler/servicio llama a `connectDB()` (conexión cacheada en `global.mongoose`).
- Operaciones multi-documento: `mongoose.startSession()` + `withTransaction` (o `startTransaction` manual). Pasar `session` a **todas** las consultas internas.
- Los modelos se registran con `models.X || model("X", Schema)` (compatible con HMR). `models/index.ts` reexporta Brand, Category, Customer, InventoryItem, Order, Product, User, Quote, Purchase, Supplier.
- Alias `@/*` → raíz del repo.
- Después de mutar productos: `revalidateProductsCache()` (`services/products/getCatalogProducts.ts`).
- Configuración editable de la tienda: `getStoreSettings()` en servidor (lectura directa, sin caché) y `useStoreSettings()` en componentes cliente (contexto `StoreSettingsProvider`, montado en los layouts de tienda y admin).
- Reglas de negocio puras compartidas entre front y back viven en `lib/` (`pricing.ts`, `shipping/shippingRules.ts`) y tienen tests en `tests/`.

---

## 4. Modelo de datos (entidades)

### 4.1 Diagrama de relaciones

```mermaid
erDiagram
    Customer ||--o| User : "1:1 (User.customerId)"
    Customer ||--o{ Order : "customerId"
    Customer ||--o{ Quote : "customerId (opcional)"
    Category ||--o{ Category : "parentId"
    Category }o--o{ Product : "categories[]"
    Brand ||--o{ Product : "brand"
    Product ||--o{ Product : "bundleItems[] (combos)"
    Product ||--o{ InventoryItem : "productId"
    Supplier ||--o{ Purchase : "supplierId"
    Purchase ||--o{ InventoryItem : "purchaseId"
    Order ||--o{ InventoryItem : "saleId (al asignar)"
    Order ||--|{ OrderItem : "items[] (embebido)"
    Order ||--o{ Payment : "payments[] (embebido)"
    Order ||--o{ Voucher : "vouchers[] (embebido)"
    OrderItem ||--o{ OrderItemAllocation : "allocations[] (embebido)"
    OrderItemAllocation }o--|| InventoryItem : "inventoryItemId"
    Quote ||--o| Order : "orderId (al convertir)"
    Purchase ||--|{ PurchaseItem : "items[] (embebido)"
```

### 4.2 Product (`models/Product.ts`)

| Campo | Tipo | Notas |
|---|---|---|
| `name`, `slug` | String | `slug` único (se genera con `generateUniqueProductSlug`) |
| `type` | `simple` \| `bundle` | Default `simple`. Combo = `bundle` |
| `regularPrice` | Number | Precio de lista **con IVA incluido**. En combos = suma de componentes |
| `salePrice` | Number \| null | Debe ser `< regularPrice` (validador). En combos es **obligatorio** |
| `effectivePrice` | Number | `salePrice` si existe y es menor, si no `regularPrice`. Es el precio que se cobra |
| `taxRate` | Number | IVA % (10.5 / 21). Si falta, el pedido usa 10.5 |
| `status` | `draft` \| `pending_review` \| `publish` \| `private` | Sólo `publish` es vendible |
| `manageStock` | Boolean | Default true; las compras sólo admiten productos con stock gestionado |
| `hasSerialNumber` | Boolean | Si es true, el inventario es 1 `InventoryItem` por serie. Combos siempre false |
| `availableStock` / `reservedStock` / `totalStock` | Number | Ver 5.2 |
| `isAvailable` | Boolean | `availableStock > 0` (se recalcula en cada movimiento) |
| `bundleItems[]` | `{productId, quantity≥1}` | Sólo combos; no se permite anidar combos |
| `bundleItemsCount` | Number | Suma de cantidades de componentes |
| `isOutlet` | Boolean | Versión con falla/usado; en los feeds de comparadores sale como `refurbished` y se excluye de Google Merchant |
| `hasFreeShipping` | Boolean | Participa de la regla de envío gratis (5.4) |
| `shippingSize` | `small` \| `standard` \| `bulky` | Regla de envío gratis mixto |
| `weight`, `dimensions{length,width,height}` | Number | Base para cotizar envío; en combos se derivan de componentes si faltan |
| `categories[]` | ObjectId→Category | |
| `brand` | ObjectId→Brand | |
| `attributes[]` | `{key,label,value(Mixed),unit}` | Valores filtrables definidos por la categoría |
| `sku`, `mpn`, `gtin` | String | Usados en feeds y búsqueda |
| `image`, `images[]` | String | URLs (Cloudinary) |
| `shortDescription`, `description` | String | HTML (TipTap) |
| `featured` | Boolean | |

Índices: texto en `name`+`sku`; `attributes.key+value`; `bundleItems.productId`; compuesto `status+isAvailable+categories+createdAt`.
La búsqueda de la tienda (`searchProducts`, `getCatalogProducts`) usa **Atlas Search** con el índice `search_products` (debe existir en el cluster) y `lib/search/normalize.ts`; la del admin usa regex (`lib/search/adminProductSearch.ts`).

### 4.3 Category, Brand
- **Category**: `name`, `slug`, `parentId` (árbol), `image`, `count`, `menuOrder` (default 999), `showInNav` (acceso directo en la barra de la tienda, hasta 4 raíz; si no hay ninguna se usan las primeras; orden y accesos se editan en `/admin/categories/menu`), `wooId` (legado), `syncedAt`, `attributeDefinitions[]` `{key,label,type: select|multiselect|number|boolean|text, options[], unit, required, filterable}`. Los atributos se **heredan** por la jerarquía (`services/categories/getEffectiveCategoryAttributes.ts`).
- **Brand**: `name` y `slug` únicos, `logo`, `description`, `isActive`.

### 4.4 Customer y User
- **Customer**: `email` (único, sparse), `firstName`, `lastName`, `phone`, `billing{...dirección}`, `document{documentType (def. DNI), number}`, `ivaCondition{code: RI|MONOTRIBUTO|CF|EXENTO, afipId}`. Puede existir sin email (alta manual desde admin).
- **User**: `customerId` (único, requerido), `email` único, `password` (hash), `role` (`customer` | `administrator`).
- **ResetToken**: `email`, `token` único, `expiresAt`, `used`. Dura 1 h.

### 4.5 Order (`models/Order.ts`)

| Campo | Notas |
|---|---|
| `customerId`, `customerEmail` | Cliente dueño del pedido |
| `status` | `pending` · `processing` · `shipped` · `ready_for_pickup` · `on_hold` · `completed` · `cancelled` · `refunded` · `failed` |
| `paymentStatus` | `pending` · `partial` · `paid` · `failed` · `refunded` |
| `billing` | Dirección + `document{documentType, number}` (requeridos) |
| `shipping` | Dirección de envío |
| `shippingMethod{method, cost}` | `local_pickup` · `andreani` · `local_shipping` · `viacargo` |
| `source` | `ecommerce` \| `admin` |
| `items[]` | Ver abajo |
| `payments[]` | Ver abajo |
| `subtotal`, `taxTotal`, `total`, `paidAmount`, `remainingAmount`, `datePaid` | Importes en ARS con IVA incluido; `taxTotal` es el IVA contenido |
| `inventoryAllocatedAt` | Marca que el inventario físico ya fue asignado |
| `vouchers[]` | Comprobantes emitidos |
| `notes` | |

**OrderItem** (embebido): `productId`, `name`, `quantity`, `unitPrice` (con IVA, snapshot), `subtotal`, `taxRate` (def. 10,5), `total`, `isBundle`, `bundleComponents[]{productId,name,quantityPerBundle,totalQuantity}` (snapshot de componentes), `allocations[]`.
**OrderItemAllocation**: `inventoryItemId`, `quantity`, `componentProductId`/`componentName` (si el ítem es combo/PC armada).
**Payment** (embebido, con `_id`): `method` (`cash|bank_transfer|debit_card|credit_card|mercadopago|other`), `status` (`pending|paid|failed|refunded`, def. `paid`), `amount`, `reference`, `paidAt`, `notes`. Validación de entrada: `lib/validators/orderPaymentSchema.ts`.

**Voucher** (embebido): `type` (`non_fiscal_receipt|fiscal_invoice|credit_note|debit_note`), `number`, `status` (`draft|issued|cancelled|replaced`), `generatedAt`, `url`, `publicId` (Cloudinary), `fiscalData`, `relatedVoucherId`, `relatedVoucherType`, `cancelledAt`, `cancelReason`. `fiscalData` es obligatorio si el tipo no es recibo y el estado es `issued`.
**FiscalData**: `cae`, `caeExpirationDate`, `fiscalNumber`, `fiscalPointOfSale`, `fiscalType` (`A|B`), `afipAuthorizedAt`, `qrData`.

### 4.6 InventoryItem
Unidad física de stock. Dos modos:
- **Serializado** (`product.hasSerialNumber`): 1 documento = 1 unidad con `serialNumber` (único, sparse, obligatorio por validador). `quantity = remainingQuantity = 1`.
- **Por lote**: 1 documento con `quantity` y `remainingQuantity` (se decrementa al vender).

Campos: `productId`, `status` (`available|reserved|sold|defective`), `purchaseId`, `saleId` (ref `Order`: pedido al que se vendió), `location` (def. `main`), `unitCost` (costo de compra en pesos sin IVA; las compras en USD se convierten con su `exchangeRate` al recibirlas), `costCurrency` / `originalUnitCost` / `costExchangeRate` (el mismo costo tal como se pagó; se copian siempre juntos con `lib/inventory/lotCost.ts`), `costPurchaseId` (lotes sumados por conteo: compra de la que se copió el costo), `defectDescription` (Outlet).
Índices por `productId+status` y `productId+status+createdAt` (para FIFO).

### 4.7 Purchase y Supplier
- **Supplier**: `taxId` (CUIT, único parcial), `name`, `email`, `phone`, `website`, `address{street,city,state,zip,country}`, `contactName`, `notes`, `isActive`.
- **Purchase**: `supplierId`, `supplierName`, `status` (`draft|confirmed|partially_received|received|cancelled`), `currency` (ARS/USD), `exchangeRate`, `items[]{productId,name,quantity,receivedQuantity,unitCost,taxRate (def. 10.5)}`, `document{type: invoice|generic, number, fileUrl, fileName, date}`, `subtotal`, `tax`, `total`, `notes`, `receivedAt`. La cotización se precarga con el dólar BNA del día del comprobante (`GET /api/admin/exchange-rate?date=`); en una compra ya recibida se corrige con `PATCH /api/admin/purchases/[id]/exchange-rate`, que recalcula el costo en pesos de sus lotes.
- **ExchangeRateHistory** (colección `exchange_rate_history`, `_id` = `AAAA-MM-DD`): dólar oficial de cada día. Lo guarda el cron horario con la cotización de las 17 hs de Argentina (`captureDailyUsdRate`); los días que falten se completan desde argentinadatos.com al pedirlos (`getUsdRateForDate`).

### 4.8 Quote (colección `quotes`)
`number` (`PRE-0001-00000001`), `date`, `expirationDate`, `status` (`draft|sent|accepted|expired|rejected|converted`), `customerId` + `customer` (snapshot embebido: nombre, email, teléfono, documento, `ivaCondition` como texto, dirección), `items[]{origin: internal|distributor|manual, productId, distributor, distributorSku, name, sku, image, quantity, costPrice, unitPrice, taxRate, discount, subtotal}`, `currency`, `exchangeRate`, `subtotal` (neto), `ivaTotal`, `discountTotal`, `total`, `notes`, `terms`, `pdfUrl`, `orderId`.

### 4.9 Auxiliares
- **AfipToken**: `ws` (único), `token`, `sign`, `expirationTime` — caché del Ticket de Acceso.
- **Counter**: `_id` string + `seq`. Secuencias atómicas (`lib/counters/getNextGenericNumber.ts` → `getNextSequence`): `purchase_generic`, `quote_1`, `voucher_REC|FAC|NC|ND`.
- **StoreSettings**: documento único `_id: "store"` con `mercadoPagoSurchargePercent` (def. 25, 0–100). Se edita en `/admin/settings`. También guarda los márgenes generales de la revisión de precios (`targetMarginPercent` def. 20, `minMarginPercent` def. 10, `priceRoundingStep` def. 100), que se leen con `getPricingSettings()` y **no** salen en `getStoreSettings()` (que llega al navegador en la tienda).
- **ProductDistributorLink** (colección `product_distributor_links`): `productId`, `distributor` (`elit|newbytes|invid|air`), `distributorProductId` (ID propio del distribuidor), `distributorSku`, `name`, `link`, `image`, `matchMethod` (`part_number|ean|manual`) y el último costo visto (`lastPrice` en ARS con IVA, `lastStock`, `lastStockLabel`, `lastCheckedAt`). Único por `productId + distributor`. `lastPriceUsd` es el mismo costo en USD a la cotización del propio distribuidor (lo completa la actualización diaria) y `previousPriceUsd` el anterior: con los dos, la revisión de precios y el aviso de Discord distinguen si cambió el producto o sólo el dólar. `previousPrice`/`priceChangedAt` (último cambio de costo ≥ 0,5%) y `missingSince` (desde cuándo el distribuidor ya no lo tiene; el DTO lo expone como `available: false`). Se borran al borrar el producto.

---

## 5. Reglas de negocio transversales

### 5.1 Precios e IVA
- `lib/pricing.ts` centraliza: `getFinalPrice` (oferta vs regular), `applyPaymentSurcharge(price, surchargePercent)` (precio "de lista" / con tarjeta, redondeado a entero), `getPriceNoTax(price, 1.21)`, `getPricing(p, surchargePercent)`. El porcentaje vigente sale de `StoreSettings` (por defecto 25 %).
- Todos los precios de venta **incluyen IVA**. El IVA de un ítem es `subtotal − subtotal/(1+taxRate/100)`.
- Tasas habituales: 10,5 % (default de pedidos, compras y presupuestos) y 21 % (factura fiscal, envío).

### 5.2 Modelo de stock (3 contadores)

| Evento | available | reserved | total |
|---|---|---|---|
| Recepción de compra | +q | — | +q |
| Pedido creado (reserva) | −q | +q | — |
| Inventario asignado (venta efectiva) | — | −q | −q |
| Pedido cancelado **sin** asignar | +q | −q | — |
| Reversión de asignación (cancelar con asignación) | +q | — | +q |

- Implementación única: `services/products/updateProductStock(productId, availableDelta, reservedDelta, session, customComponents?)`. Rechaza si `available + delta < 0`.
- Recalcula `isAvailable` y, al final, el stock de los combos afectados (`recalculateBundlesForProducts`).
- **Combos**: no tienen stock propio; al mover un combo se mueve el stock de **cada componente** (`delta × cantidad`). `availableStock` del combo = mín(⌊stock componente / cantidad⌋).
- **Regla de republicación**: si un producto (o combo) `publish` pasa de 0 a stock > 0, vuelve a `pending_review` para que un admin revise el precio.
- `PC Armada` (pedido manual): se pasan `customComponents` explícitos.

### 5.3 Combos
- Mínimo 1 componente; los duplicados se suman; los componentes deben existir y ser `simple`.
- `regularPrice` = suma de componentes; `salePrice` obligatorio y menor a esa suma.
- Peso = suma; dimensiones estimadas (máx. largo/ancho, suma de alturas) si el combo no las define.

### 5.4 Envío
- `quoteShipping` (`POST /api/shipping`): arma bultos con peso/dimensiones/valor y cotiza en Andreani o Vía Cargo; retiro local = 0.
- El front envía el **costo base**. `app/api/checkout` **recotiza** Andreani/Vía Cargo en el servidor (si la cotización falla responde 503 y no crea el pedido) y `createOrder` fuerza `local_pickup = 0` y `local_shipping = LOCAL_SHIPPING_COST (5000)`.
- **Regla de envío gratis** (`lib/shipping/getShippingModifier`, usada por el checkout y por `createOrder` sobre productos reales de la DB):
  - Algún producto con `hasFreeShipping`:
    - todos gratis → costo × 0;
    - entre los no gratis hay alguno `bulky` → × 1;
    - todos los no gratis son `small` → × 0;
    - otro caso → × 0,5.
  - Ninguno con envío gratis → × 1.

### 5.5 Recargo de Mercado Pago
Si algún pago es `mercadopago`, `createOrder` cobra `unitPrice = applyPaymentSurcharge(effectivePrice, mercadoPagoSurchargePercent)`: la misma función y el mismo porcentaje que usa el checkout para mostrar el precio, así que lo que ve el cliente coincide con lo que se cobra.

### 5.6 Pagos
- En pedidos `ecommerce` todo pago se fuerza a `pending` y, si es un único pago, su monto se reemplaza por el total calculado en el servidor; sólo el webhook de MP o el admin lo confirman.
- `services/orders/recalculateOrderPaymentStatus.ts` es la regla única: `computePaymentStatus(total, paidAmount)` (`0 → pending`, `< total → partial`, `≥ total → paid`) y `recalculateOrderPaymentStatus(order)`, que además actualiza `paidAmount`, `remainingAmount` y `datePaid`. La usan `createOrder`, `createAdminOrder`, el webhook y los endpoints de pagos. `advanceOrderStatusIfPaid(order)` pasa un pedido pagado de `pending` a `processing` (webhook y endpoints de pagos).
- El estado de pago **sólo cambia registrando pagos**; `PUT /api/admin/orders/[id]` rechaza `paymentStatus` (400). La ficha del admin y `OrderPaymentsSection` muestran `order.paymentStatus`, el mismo que exige la asignación de inventario.

### 5.7 Identificadores y numeración

| Documento | Formato | Origen |
|---|---|---|
| Pedido | `_id` de Mongo (se muestra el id completo) | `createOrder` |
| Presupuesto | `PRE-0001-00000001` | `Counter` `quote_1` (la primera vez continúa desde el último número existente) |
| Comprobante interno | `REC-` / `FAC-` / `NC-` / `ND-` + 8 dígitos | `Counter` `voucher_<prefijo>` (los anteriores conservan el formato `PREFIJO-timestamp`) |
| Factura fiscal | `PPPPP-NNNNNNNN` (punto de venta `AFIP_POINT_OF_SALE`, def. 5) | último autorizado en AFIP + 1 |
| Documento genérico de compra | `CMP-00000001` | `Counter` |

---

## 6. Flujos de trabajo

### 6.1 Compra en la tienda
1. Carrito (Zustand `mgr-cart`) con tope en `availableStock`.
2. Checkout: datos de facturación/envío → `POST /api/shipping` para cotizar (sólo para mostrar).
3. `POST /api/checkout`:
   1. Si el envío es Andreani/Vía Cargo, lo **recotiza en el servidor**; si falla → 503.
   2. Sin sesión: busca/crea `Customer` y `User` (contraseña aleatoria) por email. Si el email ya tiene cuenta, el pedido se asocia a ese cliente sin pedir login (decisión de negocio; no se modifican sus datos).
   3. Valida con `createOrderSchema`.
   4. `createOrder` (transacción): relee productos → verifica `status = publish` y stock → aplica reglas 5.4 y 5.5 → crea `Order` (`status: pending`) → reserva stock (5.2). Producto inexistente, no publicado o sin stock lanzan `BusinessError` (`lib/errors/BusinessError.ts`) y el checkout responde 409 con el motivo, que el front muestra.
   5. Fuera de la transacción: email de confirmación (`sendOrderConfirmationEmail`) y notificación a Discord, ambos no bloqueantes (un fallo del email no deja el pedido creado sin preferencia de MP).
4. Si el pago es Mercado Pago: crea una `Preference` con `external_reference = orderId` y `unit_price = total`; el front redirige al `init_point`. Si es transferencia: se muestran datos bancarios (`BANK_*`) en `/checkout/success` y por email.
5. **Webhook** (`POST /api/webhooks/mercadopago`):
   1. Valida `x-signature` con `MP_WEBHOOK_SECRET` (`lib/mercadopago/verifyWebhookSignature.ts`); firma presente e inválida → 401. Las notificaciones IPN (sin firma; `topic`/`id` pueden venir sólo en la query string) se procesan igual: la seguridad la da la re-consulta del pago a MP con nuestro token. Sin la variable, procesa igual y registra una advertencia.
   2. Para `topic = payment` consulta `Payment.get(id)` a MP; si `approved` y `transaction_amount ≥ total` (tolerancia $1), marca el pago MP como `paid` (`paidAt`, `reference`), recalcula el estado del pedido y lo pasa de `pending` a `processing`.
   3. Envía "pago confirmado". Ante errores responde 200 para evitar reintentos infinitos.

### 6.2 Ciclo de vida del pedido (`PUT /api/admin/orders/[id]`)

```
pending ─(pago confirmado)─► processing ─► shipped / ready_for_pickup ─► completed
   │                              │
   └────────────► cancelled / refunded / on_hold / failed
```
- No se puede pasar a `processing`, `shipped`, `ready_for_pickup` ni `completed` si el pago no está `paid` (salvo que haya un pago `cash`).
- El estado de pago no se edita acá (400 si viene `paymentStatus`): se registra un pago y, si el pedido queda pagado estando `pending`, pasa a `processing`.
- **Cancelar**: con `inventoryAllocatedAt` → `reverseInventoryAllocation`; sin asignación → libera reserva (usa `bundleComponents` del snapshot). **Descancelar** vuelve a reservar.
- Emails por transición: pago confirmado, enviado, listo para retirar, completado, cancelado (fallos de email se registran y no abortan).
- Pagos parciales: `POST /payments`, `PATCH|DELETE /payments/[paymentId]`. Los tres validan y recalculan el estado; POST y PATCH envían "pago confirmado" si el pedido queda pagado.
- Etiquetas de estados en `constants/status.ts`.

### 6.3 Alta manual de pedido (admin)
`POST /api/admin/orders` toma `customerId`, completa email y facturación desde el cliente y llama `createAdminOrder` (transacción): admite "PC Armada" con `ensureCustomPcProduct`, pagos ya cobrados y componentes custom; IVA por ítem (el ingresado, o el del producto, o 10,5 %); calcula `subtotal`, `taxTotal`, `total`, `paidAmount`, `remainingAmount`, `datePaid`; reserva stock salvo que se cree cancelado. Acepta un hook `afterCreate(order, session)` que corre dentro de la transacción (lo usa la conversión de presupuestos). Métodos de envío: los del modelo (`local_pickup`, `local_shipping`, `andreani`, `viacargo`). `orderDate` opcional (YYYY-MM-DD, por defecto hoy en Argentina) permite cargar ventas pasadas: se guarda como `createdAt` al mediodía de ese día (`lib/utils/orderDate.ts`); no admite fechas futuras.

### 6.4 Asignación de inventario (`POST /api/admin/orders/[id]/allocate`)
- Precondiciones: `paymentStatus = paid` y `inventoryAllocatedAt` vacío.
- `getAllocationSuggestions` propone series/lotes en orden **FIFO** por `createdAt`, sin repetir dentro de la orden; para combos/PC armada sugiere por componente.
- `allocateInventoryToOrder` (transacción) valida por ítem:
  - serializado: cantidad de series = requerida y todas `available` → pasan a `sold` con `saleId = order._id`;
  - lote: `remainingQuantity ≥ qty` (`$gte` atómico) y Σ asignado = requerido.
- Efecto en producto: `reserved −q`, `total −q`. Marca `inventoryAllocatedAt`.
- `reverseInventoryAllocation` deshace todo (al cancelar).

### 6.4b Productos: publicación y revisión
`draft → pending_review → publish → private`. Un producto que recupera stock estando publicado vuelve a `pending_review` (5.2). `/admin/products` tiene vista de pendientes (`getPendingReviewCount`) y puntaje de salud (`getProductHealth`: SKU, GTIN, imagen, peso, atributos…).

### 6.5 Compras a proveedores
1. `POST /api/admin/purchases` (estado `draft` o `confirmed`): sólo productos con `manageStock`; totales por `calculatePurchaseTotals`; documento genérico → número `CMP-…`.
2. `PUT /api/admin/purchases/[id]` edita (también puede numerar el documento genérico).
3. `POST /api/admin/purchases/[id]/receive` (`receivePurchase`, transacción):
   - Sólo desde `confirmed` o `partially_received`.
   - Valida series sin duplicados en el payload ni en DB y que `cantidad ≤ saldo pendiente`.
   - Outlet: 1 `InventoryItem` por unidad con `defectDescription` (y serie si aplica).
   - Serializado: 1 por serie. Resto: 1 lote.
   - `available += q`, `total += q`; si el producto estaba publicado y volvía de 0 → `pending_review`.
   - Recalcula combos; estado final `partially_received` o `received`; `receivedAt`.
   - `unitCost` se guarda en cada `InventoryItem` (base para margen).

### 6.6 Presupuestos
- Alta/edición (`createQuote`/`updateQuote`): el admin ingresa el precio **con IVA**; `calculateQuoteTotals` discrimina neto (`subtotal`), `ivaTotal`, `discountTotal` y `total` (redondeo a 2 decimales).
- Ítems de tres orígenes: `internal` (catálogo), `distributor` (resultado del comparador, con `costPrice`), `manual`.
- **PC Armada** (`isCustomPc: true`): la línea tiene su propio precio con IVA, alícuota única (10,5 % por defecto, como en pedidos), cantidad y descuento; `components[]` es el detalle, con la misma forma que un ítem (origen tienda, distribuidor o manual), cantidad por PC, costo y precio de referencia. Los componentes no suman al total: el precio de la PC se carga a mano, con un botón para usar la suma de los componentes. `lib/validators/quoteItemsSchema.ts` exige al menos un componente con nombre y `assertNoBundleComponents` rechaza combos. Las alertas de precio también se calculan por componente; "Actualizar costo" no cambia el precio de la PC. En el PDF se listan los componentes sin precios. UI: `components/admin/quotes/CustomPcQuoteItem.tsx`.
- PDF vía Puppeteer (`generateQuotePdf`, `GET /quotes/[id]/pdf`).
- `POST /quotes/[id]/convert` (`convertQuoteToOrder`):
  - Requisitos: estado distinto de `rejected`/`expired`, todos los ítems con `productId` (los de distribuidor o manuales deben darse de alta antes con alta rápida; en una PC Armada, todos sus componentes), cliente registrado (`customerId` o email existente) con número de documento.
  - Arma un pedido manual (retiro en local, sin pagos, precios con IVA y descuento por línea; USD × `exchangeRate`; mapeo en `lib/quotes/mapQuoteItemsToOrderItems.ts`, las PC Armadas pasan como ítems `isCustomPc` con `customComponents`) y lo crea con `createAdminOrder`, que reserva stock.
  - En la misma transacción marca el presupuesto `converted` con su `orderId`. Si ya tenía `orderId`, devuelve ese pedido (idempotente).

### 6.7 Comprobantes y facturación AFIP
`POST /api/admin/orders/[id]/vouchers/generate` → `generateVoucher`:
1. `validateVoucherGeneration`: factura fiscal exige pedido `paid` y que no exista otra `fiscal_invoice` en estado `issued`; nota de crédito exige comprobante relacionado.
2. Crea el voucher `draft` dentro del pedido.
3. **Fiscal** (`generateFiscalVoucher`, tipo A o B):
   - `getAuth()` obtiene el Ticket de Acceso desde `AfipToken` (renueva ~5 min antes de vencer); si no hay, firma un TRA (PKCS#7) con el certificado y llama a WSAA.
   - `getLastVoucher` → siguiente número; `buildInvoiceRequest` + `buildIvaBreakdown` agrupan IVA por alícuota (el envío entra como ítem al 21 %); `createVoucher` ejecuta `FECAESolicitar` con el punto de venta del request (`AFIP_POINT_OF_SALE`, def. 5).
   - El documento del cliente se convierte con `getAfipDocument` (`lib/afip/utils/mapDocumentType.ts`): DNI 96, CUIT 80, CUIL 86; sin número o tipo desconocido → Consumidor Final 99 con DocNro 0. La factura y el QR usan el mismo resultado.
   - Genera QR (`lib/afip/qr`) y guarda `fiscalData`.
4. Renderiza PDF (template HTML + Puppeteer), lo sube a Cloudinary (`uploadVoucherPdf`) y pasa el voucher a `issued`.
5. Si falla tras obtener CAE → queda `issued` (se puede regenerar el PDF con `.../regenerate`); si falla antes → `cancelled`.
6. Distribución: descarga admin (`/api/admin/vouchers/[id]/download`), pública con token HMAC (`/api/public/vouchers/[id]/download?token=…`), y reenvío por email (`.../send-email`).

### 6.8 Distribuidores y comparador
`GET /api/admin/distributors/search` (comparador, vínculos de productos y el buscador de distribuidores de presupuestos, todos con filtro opcional por categoría `category`) → `getDistributorProducts` consulta Elit, NewBytes, Invid y AIR en paralelo, normaliza a `{id, distributor, sku, name, price, stock, image, link}` filtrando por categoría según el mapeo de `ComparatorCategory` (colección `comparator_categories`, editable en `/admin/comparator/categories`; un distribuidor sin mapeo para la categoría elegida no se consulta).

**Ajuste de precios por dólar** (`/admin/comparator/dollar`, `services/pricing/dollar/`, cálculo en `lib/dollarAdjustment.ts`): propone precios según la variación del dólar BNA de las 17 hs y no cambia nada hasta que se aplica. Participan los productos según `Product.dollarAdjust`, su categoría (`Category.dollarAdjust`, heredable) o `StoreSettings.dollarAdjustDefault` (apagado). Cada producto guarda en `dollarBase` el último precio puesto a mano y el dólar de ese momento; lo registra un `pre("save")` de `Product`, así que **un cambio de precio a mano tiene que pasar por `save()`** y uno que no lo sea (ofertas del día, combos), por `updateOne`. Precio nuevo = base × dólar de hoy ÷ dólar base, redondeado: sale siempre del base y no acumula redondeos. Las ofertas propias se ajustan con el precio normal; los productos en oferta del día esperan a que termine; en los combos se ajusta su precio de oferta. Las bajas sólo se proponen (arrancan sin elegir). Cada ajuste queda en `price_adjustments` y se puede deshacer, salvo los precios tocados después. **Modo automático** (`StoreSettings.dollarAutoMode`: `off` por defecto, `notify` o `apply`; `runAutomaticDollarAdjustment`, cron `/api/cron/dollar-prices` cada hora a los 20 minutos): trabaja una vez por día, con la cotización de las 17 hs ya guardada. Aplica sólo subas entre `dollarAutoMinPercent` y `dollarAutoMaxPercent` (medidas sin redondeo contra el precio actual); las bajas y lo que supera el máximo sólo se avisan por Discord. Deshacer cualquier ajuste pasa el modo de `apply` a `notify`, para que no vuelva a subir lo mismo.

**Costo histórico y a dólar de hoy**: `unitCost` (pesos, dólar del día de la compra) es el que se usa para saber cuánto se ganó: "vendido bajo costo", bajas por conteo y estadísticas de garantías. `replacementCost()` (`lib/inventory/lotCost.ts`) pasa lo pagado en USD a la cotización vigente y es para decidir: la revisión de precios y la ficha del serial lo muestran al lado del histórico, y en stock a rotar "Reposición más barata" compara contra él (`averageUnitCostToday`), porque los distribuidores cotizan al dólar de hoy. Lo comprado en pesos queda a su costo histórico. La nota de crédito del proveedor (RMA) guarda moneda y cotización (`creditCurrency`, `creditExchangeRate`) y se suma en pesos.

**Presupuestos en dólares**: `currency` es la moneda de los precios y descuentos; los costos (`costPrice`) están siempre en pesos. El catálogo y los mayoristas trabajan en pesos, así que al agregarlos se pasan a USD con la cotización del presupuesto (`fromArs`), y al cambiar la moneda se convierten todos los precios (`lib/quotes/currency.ts`), con opción de volver atrás. No se guarda un presupuesto en USD con cotización 1. Al convertirlo en venta se elige la cotización: la de hoy (por defecto) o la del presupuesto (`POST /api/admin/quotes/[id]/convert` con `exchangeRate`), y queda anotada en el pedido. "Actualizar costo" en un presupuesto en USD sólo cambia el precio si cambió el costo en USD. Un producto propio comprado en dólares ofrece además su costo a dólar de hoy (`stock_replacement`), que nunca se elige solo.

**Alertas de precio en presupuestos**: los ítems de distribuidores en dólares (Invid y AIR) guardan `costPriceUsd` y `costExchangeRate` (cotización usada), y `distributorSku` es el ID propio del distribuidor (ID de Invid, `Codigo` de AIR). Las alertas no se persisten: se calculan al mostrar el presupuesto (`getQuotePriceContext` + `lib/quotes/priceAlerts.ts`) comparando contra el catálogo local y el dólar vigente, sólo en presupuestos abiertos (`draft`/`sent`/`accepted` no vencidos). Avisan si el costo USD varió 2% o más, o si el dólar subió 10% o más. En el detalle, "Actualizar costo y precio" toma el costo y el dólar actuales y mantiene el margen; "Ignorar" guarda los valores vigentes en `alertAckPriceUsd`/`alertAckExchangeRate` y sólo se vuelve a avisar si cambian otra vez por encima del umbral. Ambas acciones se aplican al guardar. El listado muestra un badge con la cantidad de ítems con alerta. (Se calculan en lectura porque `updateQuote` reemplaza los ítems y les cambia el `_id` en cada guardado.)

**Categorías del comparador**: cada `ComparatorCategory` tiene `key` (valor de `?category=`), nombre, orden, activa y su equivalente por distribuidor: Elit `[{paramType: categoria|sub_categoria, value}]`, NewBytes `[description]` (se envía con guiones en vez de espacios, `toNewBytesCategoryParam`) Invid `[ID o nombre]` y AIR `[código de rubro]`. Si la colección está vacía se carga con `DEFAULT_COMPARATOR_CATEGORIES` (el mapeo que antes estaba hardcodeado). El formulario ofrece los listados reales: NewBytes desde `GET /v1/categories`, Invid y AIR desde sus catálogos locales y Elit (sin endpoint de categorías) desde `distributor_categories_seen`, donde cada búsqueda registra los `categoria`/`sub_categoria` de los productos. API: `GET/POST /api/admin/distributors/categories`, `PUT/DELETE /api/admin/distributors/categories/[id]`. Los resultados se pueden agregar como ítems de presupuesto.

**Invid** no tiene búsqueda en su API y limita `articulo.php` a 50 requests/hora (100 artículos por página), así que se trabaja con una copia local: `syncInvidCatalog` recorre el catálogo completo (~15 requests) y lo guarda en `invid_catalog_items` (`InvidCatalogItem`); `searchInvidCatalog` busca ahí con `normalizeSearch` y convierte `FINAL_PRICE` (USD, con IVA) a pesos con el dólar oficial BNA (`getUsdExchangeRate`, colección `exchange_rates`, fuente dolarapi.com, se refresca cada hora). El token (24 h), el lock de sincronización y el cupo informado por `X-RateLimit-*` se guardan en `DistributorSyncState` (`_id: "invid"`). Si `STOCK` no viene (la cuenta no tiene permiso), se usa la leyenda `STOCK_STATUS` (`stockLabel`). El link a la página del producto se arma con `buildInvidProductUrl`: el título como slug, `---det--` y el ID de Invid (ej: `https://www.invidcomputers.com/teclado-genius-luxemate-120-black-usb-3951---det--0418057`). La sincronización registra en `previousFinalPrice`/`priceChangedAt` variaciones de 2% o más. Se dispara desde el botón "Sincronizar ahora" del comparador (`POST /api/admin/distributors/invid/sync`; `GET` devuelve estado y categorías). En el mapeo de categorías, los valores de Invid pueden ser IDs numéricos o nombres: los nombres se comparan por palabras sin plurales ni conectores (`buildCategoryNamePattern`), así que no hace falta el nombre exacto; las categorías reales se ven en el comparador ("Ver categorías de Invid") o, como respaldo, con `after()` si el catálogo tiene más de 3 horas. En producción la sincroniza cada hora Vercel Cron (`vercel.json` → `GET /api/cron/invid-sync`, protegido con `Authorization: Bearer CRON_SECRET` y excluido del matcher de `proxy.ts`), que además refresca la cotización del dólar.

**AIR** no tiene API pública: la lista se descarga de su intranet (`air-intra.com.ar/2025`), que **no acepta conexiones desde Vercel** (connect timeout; la API `api.air-intra.com` y el portal viejo están en otro servidor, pero no hay acceso documentado). Por eso la descarga corre en una PC con una tarea programada (`tools/air-upload`, ver su README) que sube los archivos a `POST /api/cron/air-import` (`Authorization: Bearer AIR_IMPORT_TOKEN`; el Security Checkpoint del firewall de Vercel necesita una regla Bypass para esa ruta). `downloadAirFiles` inicia sesión con un POST al formulario de login (`urbid`/`urbpass`, credenciales `AIR_USER`/`AIR_PASSWORD`), conserva la cookie `PHPSESSID` y baja `consultas/descargas.php?type=csv` (filtro `estado: "T"`, `stock: "D"`; con `estado: "D"` la intranet a veces devuelve una docena de artículos) y `cache/rubros.txt` (JSON con los nombres de rubros y, dentro, de los grupos, que son las marcas). El CSV dice ser UTF-8 pero viene en Windows-1252 y tiene comillas sin escapar, por eso `lib/distributors/airMapper.ts` decodifica con respaldo y separa por `","`. Columnas: `Codigo`, `Descripcion`, `lista3` (precio en USD **sin IVA**), `Tipo` (se guarda, sin uso), `IVA` (alícuota a sumar), stock por depósito `ROS`/`MZA`/`CBA`/`LUG` (se usa `ROS`; si no hay pero sí en otros depósitos se muestra "Sin stock en ROS (otros depósitos: N)"), `Grupo` (marca), `Rubro` (categoría) y `Part Number`. `importAirCatalog` guarda la lista en `air_catalog_items` (`AirCatalogItem`) con `finalPrice = lista3 × (1 + IVA/100)`, registra variaciones de 2% o más y marca como no disponibles los artículos que dejaron de aparecer; el lock y el estado están en `DistributorSyncState` (`_id: "air"`). Una lista con menos de la mitad de artículos que la anterior se rechaza (`isIncompleteAirList`). Si falla el login, el error lo informa la tarea en su log (`tools/air-upload/air-upload.log`) y el panel de AIR del comparador avisa cuando la lista tiene más de 6 horas. Las categorías creadas antes de sumar AIR reciben una vez el mapeo de `DEFAULT_COMPARATOR_CATEGORIES` (`backfillAirMapping`).

**PCMODD** pasa su lista en una hoja de Google Sheets pública que va actualizando. El link va en la variable `PCMODD_SHEET_URL` (no en el código ni en los logs: no conviene que la tenga cualquiera); sin ella, PCMODD no aparece. `syncPcmoddCatalog` la baja como CSV (`buildSheetCsvUrl`: ID y `gid` de la pestaña) cada hora junto con el cron de Invid (`GET /api/cron/invid-sync`) y la guarda en `pcmodd_catalog_items` (`PcmoddCatalogItem`). Formato (`lib/distributors/pcmoddMapper.ts`): A = producto, B = precio en USD **sin IVA** (`$1.234,56`), C = alícuota (`21,00` / `10,50`); la hoja está agrupada por marca: una fila sin precio en B ni alícuota en C encabeza sus productos (la marca es el texto de A o, si A está vacía, el primer texto de la fila que no sea un número ni un título como "USD"/"IVA"); hay filas en blanco entre grupos. A veces la marca está en una segunda línea de la celda del último producto de la marca anterior (en la hoja se ve como una fila más, sin espacio arriba): si esa última línea tiene forma de marca (corta y sin minúsculas), abre el grupo siguiente (`splitNameCell`). No tiene códigos ni stock: el ID es marca + nombre normalizados (si cambian el nombre es otro ítem), se toma como disponible con la leyenda "Stock sin informar" y se vincula por nombre (sugerencias), no por part number. En el mapeo de categorías del comparador se usa la marca (opcional). Mismas protecciones que AIR: no se importa si llega con menos de la mitad de los productos, y los cambios de 2% o más quedan en `previousFinalPrice`. En **Configuración → Distribuidores** se elige si se suma el IVA de la columna C (`StoreSettings.pcmoddApplyIva`, por defecto sí; sólo admin, va aparte de getStoreSettings porque ese llega a la tienda); apagado, el costo es el precio tal cual. Al cambiarlo, `recalculatePcmoddPrices` recalcula en el momento el `finalPrice` de todo el catálogo, sin registrarlo como cambio de precio.

**Vínculos con distribuidores**: cada producto (no combo) puede vincularse con su equivalente en cada distribuidor (`ProductDistributorLink`, servicios en `services/distributors/links/`), para comparar el precio de venta (`effectivePrice`) con el costo. En el formulario del producto, el panel "Distribuidores" muestra los vínculos con su costo, stock y margen sobre el costo, sugiere coincidencias exactas por part number (`mpn` o `sku` normalizados, mínimo 5 caracteres: `lib/distributors/productLinks.ts`) o EAN (`gtin`) y permite buscar a mano (por texto y/o categoría del comparador). Los resultados se agrupan por distribuidor y no muestran lo que ya está vinculado. El mismo panel aparece en la edición rápida del listado de productos. En el comparador, la columna "Tu producto" muestra a qué producto está vinculado cada resultado y permite vincularlo; "Vincular automáticamente" cruza todo el catálogo contra Invid y AIR y crea los vínculos con un único candidato, sin tocar los existentes (los casos con varios candidatos se informan). Invid y AIR muestran siempre el costo vigente de su copia local (`applyLocalCatalogPrices`); Elit y NewBytes, el último guardado.

**Revisión de precios** (`/admin/comparator/pricing`, `services/pricing/getPriceReview.ts`): compara el `effectivePrice` de cada producto (sin combos ni el producto sistema de PC Armada) con el **mejor costo con stock** de sus vínculos disponibles. Margen = (precio − costo) / costo; estado `below_min` / `below_target` / `ok` / `no_cost` y precio sugerido = costo × (1 + objetivo), redondeado hacia arriba al múltiplo configurado (`lib/priceReview.ts`). Los márgenes salen de la categoría del producto: se recorre cada categoría hacia arriba en la jerarquía y se usa la primera que defina el valor (objetivo y mínimo por separado; el mínimo nunca supera al objetivo); si ninguna lo define, el general. Se configuran en `/admin/comparator/margins` (campos `Category.targetMarginPercent`/`minMarginPercent`, `null` = hereda; no los expone `mapCategoryToDTO`). Muestra también el último costo de compra (`InventoryItem.unitCost`, neto, pasado a c/IVA con la alícuota del producto). Vistas: vinculados, bajo el mínimo, bajo el objetivo, sin stock en distribuidores, sin vincular, con sugerencias de vínculo y todos; filtros por categoría, estado de publicación y stock propio (`availableStock`). "Aplicar" (`POST /api/admin/pricing/apply`, `applyProductPrices`) usa `updateProductQuickFields`: si hay una oferta vigente y el precio nuevo sigue por debajo del regular, cambia la oferta; si no, cambia el regular y quita la oferta.

**Referencias en la revisión de precios**: cada fila suma el precio de venta de las tiendas de referencia vinculadas (`getReferencesForProducts`), con la diferencia de nuestro precio contra el suyo. Se compara contra la referencia más barata con stock (si ninguna tiene, la más barata publicada; `compareWithReferences` en `lib/priceReview.ts`): `referenceDiff` > 1% = "Más caro que referencias" (`view=ref_expensive`), ≤ −5% = "Más barato que referencias" (`view=ref_cheaper`, margen para subir); esas vistas se ordenan por la diferencia. Tocar el precio de una referencia lo carga en "Nuevo precio" (no lo aplica), y el precio escrito muestra el margen sobre el costo y la diferencia contra la referencia.

**Actualización diaria de costos y aviso** (`GET /api/cron/distributor-prices`, Vercel Cron `0 10 * * *` = 7:00 de Argentina, `CRON_SECRET`): `refreshRemoteLinkPrices` actualiza los vínculos de Elit y NewBytes (los de Invid/AIR ya leen su copia local). NewBytes: `GET /v1/` sin filtros devuelve el catálogo completo con y sin stock (~3.000 productos, un pedido). Elit: `productos` pagina de a 100 como máximo con `offset` desde 1 (1, 101, 201…; ~1.800 productos) y admite `?id=`; con hasta 20 vínculos se consulta por ID, con más se recorre el catálogo cortando cuando aparecieron todos. Un producto sólo se marca faltante (`missingSince`) si la consulta fue completa y sin errores (y, en NewBytes, si la lista tiene al menos 500 productos). Lock y estado en `DistributorSyncState` (`_id: "link-prices"`); botón "Actualizar ahora" en la revisión (`POST /api/admin/pricing/refresh-costs`). Después, `notifyPriceAlerts` manda a Discord (`DISCORD_WEBHOOK_URL`) los productos publicados que **pasaron** a estar bajo el margen mínimo desde el aviso anterior (estado en `DistributorSyncState` `price-alerts`: `alertedProductIds`, `lastDigestAt`) y los costos vinculados que variaron 5% o más (Elit/NewBytes de la actualización; Invid/AIR de `previousFinalPrice`/`priceChangedAt` de su sincronización). Si no hay novedades no manda nada. La primera corrida avisa todos los que estén bajo el mínimo. Al final corre `generateLinkSuggestions` (ver abajo). Elit y NewBytes se consultan con `requestElitProducts`/`requestNewBytesProducts` y se normalizan con `lib/distributors/elitMapper.ts`/`newbytesMapper.ts` (los usa también el comparador).

**Sugerencias de vínculo** (`services/distributors/links/generateLinkSuggestions.ts`, modelo `ProductLinkSuggestion`): recorre los catálogos completos de los cuatro distribuidores (Invid/AIR de la copia local, NewBytes en un pedido, Elit con `fetchElitCatalog`) y, para cada producto (no combo) en los distribuidores con los que todavía no está vinculado, guarda candidatos: por part number/EAN (hasta 3) y, si no hay, por nombre parecido (hasta 2, `lib/distributors/nameMatching.ts`). La similitud por nombre pondera cada palabra por lo rara que es en el catálogo (IDF), exige al menos una palabra distintiva en común (modelo o palabra poco frecuente, sin contar marcas ni tipos de producto) y descarta si difieren capacidad/potencia/frecuencia, número o código de modelo, socket, chipset, marca o tipo de producto; umbral 0,55. No crea vínculos: en la revisión de precios cada fila muestra sus sugerencias para vincular o descartar (`DELETE /api/admin/pricing/link-suggestions/[id]` las marca con `dismissedAt` y no se vuelven a proponer). Corre todos los días con el cron de costos y a mano con "Buscar ahora" (`POST /api/admin/pricing/link-suggestions`); estado en `DistributorSyncState` (`_id: "link-suggestions"`). Si un distribuidor falla, conserva sus sugerencias anteriores. `scripts/link-suggestions-dry-run.ts` (local) las calcula sin guardar, para calibrar.

**Referencias de precio de venta** (en construcción): copia local de los catálogos de tiendas que se usan como referencia del precio de venta (no de costo), configuradas en `lib/priceReference/sources.ts`. Las tiendas **bloquean las IPs de Vercel** (403 de Cloudflare), así que las páginas se leen desde una PC con una tarea programada (`tools/price-reference-upload`, ver su README), con el mismo esquema que AIR: `GET /api/cron/price-reference-upload?source=` devuelve la cola (`getReferenceQueue`) y `POST` recibe lo leído (`action`: `sitemap` → `saveReferenceSitemap`, `pages` → `saveReferencePages`, `finish` → `finishReferenceRun`; validado con `priceReferenceUploadSchema`), autenticado con `Authorization: Bearer PRICE_REFERENCE_TOKEN` y con regla Bypass en el firewall de Vercel. El recorrido (`runReferencePass`, sin acceso a la base) relee el sitemap una vez por día y lee hasta 400 páginas por pasada (2 en paralelo con pausa de 0,7 s), por prioridad: nunca leídas, modificadas según el `lastmod` del sitemap, vinculadas con más de 4 h (`linked`) y el resto con más de 24 h. El único lector hoy es `sitemap-jsonld`, para sitios WooCommerce: extrae el JSON-LD de schema.org (`lib/priceReference/jsonLdProduct.ts`: nombre, SKU, GTIN, marca, precio vigente y de lista, disponibilidad y breadcrumb). Se guarda en `reference_catalog_items` (`ReferenceCatalogItem`, único por `source` + `url`), con `previousPrice`/`priceChangedAt` ante cualquier cambio del precio vigente y `missingSince` si la página da 404 o sale del sitemap. Si el sitio responde 403/429 o Cloudflare pide verificación, la pasada se corta y el error queda en `DistributorSyncState` (`_id: "price-reference:<fuente>"`). No se usa la API de WooCommerce (`/wp-json/wc/`), que los `robots.txt` suelen excluir.

El otro lector es `catalog-json`, para tiendas que publican el catálogo completo en un archivo (`lib/priceReference/catalogJson.ts`, forma del de Compra Gamer: `id_producto`, `nombre`, `precioEspecial` = contado, `precioLista`, `stock`, `vendible`, `codigo_principal` = ["SKU: …"]). La PC lo descarga entero en cada ejecución (`runCatalogSync`) y lo sube en tandas (`action: "catalog"` → `saveReferenceCatalogBatch`; `catalog-finish` → `finishReferenceCatalog`, que da de baja lo que no vino salvo que el archivo traiga menos de la mitad de lo que había). Esos ítems se identifican por `externalId` (el ID de la tienda), porque la URL incluye el nombre. Se descartan los combos (categoría 55: kits y PCs armadas), el outlet y lo que sólo se vende en combos o en su armador de PC; los paquetes con " + " en el nombre (notebook + mouse) se guardan sin código, porque llevan el SKU de un componente y la vinculación automática los confundiría con el producto suelto.

**Vínculos con referencias de precio**: cada producto (no combo) puede vincularse con un ítem por tienda de referencia (`ProductReferenceLink`, único por `productId` + `source`; servicios en `services/priceReference/links/`). Los precios no se copian al vínculo: se leen del `ReferenceCatalogItem`, que se actualiza solo. Al terminar cada pasada de la PC (`action: "finish"`), `autoLinkReferencesByCode` vincula los productos con exactamente un ítem del mismo part number (mpn/sku contra el SKU de la tienda, sin guiones) o EAN (contra el GTIN); los casos con más de uno quedan para resolver a mano (`lib/priceReference/referenceMatching.ts`). Desvincular no borra: marca `dismissed`, para que la vinculación automática no lo rehaga y el ítem no vuelva a sugerirse. Los ítems vinculados quedan con `linked: true` y se releen cada 4 h. En el producto (formulario y edición rápida) el panel "Referencias de precio" muestra el precio vigente y de lista de cada tienda con la diferencia contra el nuestro (contado contra su precio vigente; con recargo de Mercado Pago contra su lista), sugerencias por código y por nombre (`nameMatching`, índice armado sobre los catálogos de referencia) y búsqueda manual (`GET /api/admin/price-references/search`). API: `GET/POST /api/admin/products/[id]/price-references`, `DELETE …/[linkId]`, `GET …/suggestions`.

### 6.8b Ofertas del día
En `/admin/daily-deals` se configura un sorteo diario de productos en oferta (configuración en `DailyDealConfig`, documento único `daily-deals`, colección `daily_deal_config`; historial en `DailyDeal`, una tanda por fecha YYYY-MM-DD de Argentina). - **Ciclo diario** (`runDailyDeals`): el cron `GET /api/cron/daily-deals` corre a las 00:00 de Argentina (03:00 UTC) y, como respaldo, el cron horario de Invid lo vuelve a llamar (si ya está hecho no hace nada). Primero `finishPastDeals` termina las tandas de días anteriores; después `createTodayDeal` sortea, guarda la tanda (la fecha es única: dos ejecuciones cruzadas no duplican) y aplica los precios.
- **Aplicar y restaurar** (`services/dailyDeals/dealPrices.ts`): la oferta escribe `salePrice` = `effectivePrice` = precio de oferta, así el carrito, el checkout, Mercado Pago, los feeds y `/productos/ofertas` la toman sin cambios. Sólo se aplica si el producto sigue sin oferta propia y con el mismo precio normal. Al terminar se restaura (`salePrice` null, `effectivePrice` = `regularPrice`) sólo si el `salePrice` sigue siendo el de la oferta: si el admin cambió el precio durante el día, se respeta su cambio. Aplicar un precio desde la revisión de precios a un producto en oferta del día cambia el regular y quita la oferta (no queda como oferta permanente).
- **Inicio programado**: al activar, el admin elige empezar ahora o un día (`startDate`, YYYY-MM-DD, a las 00:00). Hasta ese día `createTodayDeal` no sortea (`not_started`) y el panel ofrece "Empezar ahora" (`POST /api/admin/daily-deals/today` con `action: "start"`, `startDailyDealsNow`: borra la fecha y genera la de hoy). Una fecha que ya llegó se guarda como null. Si al guardar las ofertas dejan de correr hoy (se desactivan o se programan para otro día) se cancela la de hoy; si empiezan a correr, se genera en el momento.
- **Admin**: "Oferta de hoy" con "Generar ahora", "Sortear otros" (cancela la actual y sortea sin repetir esos productos), "Cancelar" y "Quitar" por producto, e historial. Al desactivar se cancela la de hoy; al activar se genera en el momento. Una tanda cancelada queda guardada con estado `cancelled` para que el cron no la vuelva a generar ese día. En la revisión de precios el producto lleva la etiqueta "oferta del día".
- **Oferta vigente para la tienda**: `getActiveDailyDeal` (hora de fin e IDs de los productos que siguen con el precio de la oferta). El layout de la tienda la lee en cada request (si falla, sigue sin oferta) y la pasa a `DailyDealProvider` (`useDailyDeal`, `useDailyDealEndsAt(productId)`). Como las páginas de producto y del catálogo están cacheadas, la etiqueta "Oferta del día" y la cuenta regresiva salen de ese contexto, no del HTML cacheado.
- **Tienda**: `/ofertas-del-dia` (sin caché) lista los productos de la tanda con la cuenta regresiva. `DailyDealModal` avisa que hay ofertas como mucho una vez cada 3 h por navegador (`localStorage`, clave `daily-deal-modal-shown-at`; no aparece en la sección, el checkout, el login ni "Mi cuenta"). En la barra superior, `DailyDealNavLink` lleva a la sección con el tiempo que falta (sólo con oferta vigente). `ProductCard` muestra la etiqueta, el % de descuento (`discountPercentOf`) y la cuenta regresiva sobre la imagen, y la página del producto, `ProductDailyDealBanner` con el % OFF. Todas las cuentas regresivas comparten un reloj (`components/dailyDeals/useCountdown.ts`) y se muestran recién en el cliente.
- **Quién participa** (`lib/dailyDeals/selection.ts`, `evaluateDealProduct`): productos publicados y visibles en la tienda (`isAvailable`), sin combos, outlet ni la PC armada, sin `salePrice` propio, con costo conocido por un distribuidor vinculado y utilidad sobre el costo **antes del descuento** que alcance al menos el escalón más bajo de `discountTiers`. Con `requireDistributorStock` (por defecto) el costo tiene que ser de un distribuidor con stock (PCMODD, "Stock sin informar", cuenta como con stock); apagado, sin ninguno con stock se usa el menor último precio conocido.
- **Precio de oferta**: escalones utilidad → descuento (`discountTiers`, 1 a 10, `{ minMarginPercent, discountPercent }`). Cada producto lleva el descuento del escalón más alto que alcanza su utilidad (`pickDiscountTier`); el precio es el normal − ese descuento, redondeado hacia abajo con el paso de redondeo de la revisión de precios. Utilidad resultante = (1 + m)(1 − d) − 1 (30% y 10% → 17%); el validador no deja guardar un escalón que pueda quedar bajo el costo (el peor caso es un producto que justo llega a su utilidad mínima) ni dos con la misma utilidad, y los guarda ordenados. Los documentos viejos con `minMarginPercent`/`discountPercent` se leen como un único escalón y esos campos se borran al guardar.
- **Grupos** (`selectDailyDeals`): dentro de un grupo los filtros (proveedores, categorías con subcategorías, marcas) se cruzan; entre grupos se suman. Se llenan en orden, cada uno hasta su cupo (`maxProducts`) y entre todos hasta `productCount`. Primero con productos que no salieron en los últimos `noRepeatDays` días; si no alcanzan, se completa con los que salieron hace más tiempo. Sin grupos participa todo lo elegible.
- **Simulación**: `previewDailyDeals` (`POST /api/admin/daily-deals/preview`, con la configuración del formulario) devuelve los elegidos con precio, costo y utilidad antes/después, cuántos cumplen cada grupo y por qué quedan afuera los demás.

### 6.8c Instagram
En `/admin/instagram` se publican posts en Instagram con la API oficial, con el "inicio de sesión unificado" de Meta (`graph.facebook.com`, `lib/instagram/graph.ts`; las apps nuevas ya no pueden usar "Instagram Login" ni `graph.instagram.com`). Las historias no sirven para esto: la API no permite stickers (ni de link ni de hashtag) y no tienen descripción; por eso se usan posts con "Comentá COMPRAR" y un bot que manda el link por DM.
- **Conexión** (`services/instagram/instagramAccess.ts`): el token es `INSTAGRAM_ACCESS_TOKEN`, un token de usuario del sistema generado en la configuración "API setup with Unified login" de la app de Meta (no vence, no se renueva y no se guarda en la base). La cuenta donde se publica sale de `GET /me/assigned_instagram_accounts` (con este token, `/me` devuelve el usuario del sistema, no la cuenta); si el token tiene varias cuentas asignadas, se elige con `INSTAGRAM_USER_ID`. `InstagramAccount` (documento único) guarda id, usuario y la huella sha256 del token: si la variable cambia, se vuelve a averiguar la cuenta. El botón "Verificar conexión" la consulta de nuevo. El último error de la API se muestra en el panel.
- **Imagen** (`lib/instagram/postImage.tsx`): 1080×1350 (4:5) generada con `ImageResponse` de `next/og`: foto del producto (Cloudinary con `f_jpg` y fondo blanco; el generador no lee WebP), marca, nombre, precio en efectivo, precio tachado y % si está en oferta, y "Comentá {palabra}". Si la foto falla, la arma sin foto. Usa Inter 400/600/800 (subconjunto latino, WOFF, en `assets/fonts/` con su licencia OFL); `next.config.ts` la incluye en `/api/admin/instagram/**` y `/api/cron/**` con `outputFileTracingIncludes`. Se sube a Cloudinary como JPEG (`uploadGeneratedJpeg`, carpeta `mgrtechno/instagram`): Instagram sólo acepta JPEG desde una URL pública.
- **Descripción** (`lib/instagram/caption.ts`): plantillas editables con marcadores (`{nombre}`, `{marca}`, `{precio}`, `{precio_anterior}`, `{descuento}`, `{palabra}`, `{hashtags}`; en la de ofertas del día, `{productos}` y `{cantidad}`). Hashtags (`services/instagram/resolveHashtags.ts`), hasta 5 por post o historia (Instagram admite 30; la tienda usa 5): sin la marca, primero los de las categorías del producto y sus categorías superiores y después los generales; con la opción "Agregar el hashtag de la marca" (`brandHashtags`, prendida por defecto), primero los generales (fijos), después la marca de cada producto (`brandHashtagsFor`, una vez por marca) y las categorías sólo para completar. **Hashtags del día**: una tarea programada de Claude revisa la oferta del día cada mañana y los carga en `/api/webhooks/instagram-hashtags` (`Authorization: Bearer <INSTAGRAM_HASHTAGS_TOKEN>`; bajo `/api/webhooks` para quedar fuera de `proxy.ts` y del desafío del firewall): `GET` devuelve los productos de la oferta de hoy (marca, categoría, link y los hashtags que se usarían hoy) y `PUT` `{ products: [{ productId, hashtags }], carousel? }` los guarda en `InstagramDailyHashtags` (sólo productos de la oferta de hoy; valen ese día y se borran a los 3 días). Ese día, los posts e historias del producto (o el carrusel) los ponen después de los generales y antes que la marca. La descripción, hasta 2200 caracteres.
- **Publicar** (`publishInstagramPost`): un producto (botón en su ficha del admin, sólo si está publicado) o el carrusel de las ofertas del día (hasta 10). Crea los contenedores, espera a que Instagram los procese y publica. `InstagramPost` guarda qué productos muestra y la palabra vigente, para el bot de DMs.
- **Respuesta a los comentarios** (`app/api/webhooks/instagram`, `services/instagram/handleInstagramComment.ts`, lógica pura en `lib/instagram/commentReply.ts`): Meta avisa cada comentario nuevo al webhook. `GET` responde la verificación (`hub.challenge`) si coincide `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`; `POST` valida `X-Hub-Signature-256` (HMAC-SHA256 del cuerpo crudo con `INSTAGRAM_APP_SECRET`, el App Secret de la app de Meta), contesta 200 y procesa con `after()`. Cada comentario se guarda en `InstagramCommentReply` con su id único (Meta reintenta hasta 36 h: no se responde dos veces). Si tiene la palabra (sin importar mayúsculas, tildes ni signos), es de un post de `InstagramPost` y no es de la propia cuenta, se manda una respuesta privada (`POST /{ig-id}/messages` con `recipient.comment_id`; Meta permite una por comentario, dentro de los 7 días, sólo texto hasta 1000 bytes) con el link del producto o un renglón por producto y el link a `/ofertas-del-dia`; si el usuario ya recibió el link por ese post, no se insiste. Opcionalmente, una respuesta pública (`POST /{comment-id}/replies`). Plantillas y el interruptor `autoReplyEnabled` se editan en `/admin/instagram`, donde también se listan los últimos comentarios con la palabra. La cuenta se suscribe a los avisos con el botón "Suscribir la cuenta" (`POST /{ig-id}/subscribed_apps`, campo `comments`), además de configurar la URL del webhook en la app de Meta.
- **Historias** (`publishInstagramStory`, `POST /api/admin/instagram/story`, botón "Publicar historia" en la ficha del producto): una historia por producto, imagen 1080×1920 (`renderPostImage` con `format: "story"`; deja libres ~230 px arriba y ~300 abajo, que tapa Instagram) con "Respondé {palabra}". La API no permite stickers (ni de link). La descripción lleva sólo los hashtags (los mismos que un post del producto); la documentación de Meta no dice si las historias la aceptan: si la API la rechaza, se publica sin descripción. Se guarda en `InstagramPost` con `format: "story"`. Quien responde la historia le escribe a la cuenta por DM: Meta lo avisa en el campo `messages` del webhook con `message.reply_to.story.id` (`parseStoryReplyEvents`; se ignoran los `is_echo`). `handleInstagramStoryReply` busca el usuario (`GET /{igsid}?fields=username`; si falla, el saludo va sin `@`), arma el DM con el link corto del producto (plantilla de producto, también en las historias de ofertas del día) y lo manda con `POST /{ig-id}/messages` y `recipient.id` (ventana de 24 h). Queda en `InstagramCommentReply` con `source: "story_reply"` y el id del mensaje. Requiere el permiso `instagram_manage_messages`, el campo `messages` en el webhook de la app y la suscripción de la cuenta a `comments,messages` (el botón "Suscribir la cuenta"; si Meta rechaza `messages`, queda sólo `comments` y lo avisa). Las métricas de una historia sólo se pueden consultar mientras está publicada (24 h); no tiene me gusta ni comentarios.
- **Historias de las ofertas del día programadas** (`services/instagram/storyQueue.ts`, modelo `InstagramStoryQueue`, horarios en `lib/instagram/storySchedule.ts`): una historia por producto de la oferta vigente (hasta 10), separadas por `storiesIntervalMinutes` (10 a 360, por defecto 60) desde `storiesStartTime` (HH:mm de Argentina, por defecto 10:00), para volver a aparecer primero en las historias varias veces en el día. Con `autoPublishDailyDealStories`, el cron `/api/cron/instagram-stories` (cada 5 min) las programa al llegar la hora de inicio (una vez por día: si se cancelan, no se reprograman) y publica las que ya les tocó, hasta 2 por pasada (`findOneAndUpdate` pending → publishing; si queda "publishing" más de 10 min, se da por fallida). No salen si el producto dejó de estar en la oferta, si la oferta terminó, ni las que caerían después del fin de la oferta. A mano, en la pestaña Métricas: "Programar ahora" (la primera ya, las demás con el intervalo) y "Cancelar pendientes" (`POST /api/admin/instagram/story-queue`). El mismo cron actualiza cada hora las métricas de las historias vigentes (`refreshInstagramInsights({ storiesOnly: true })`; a las historias no se les pide `saved`).
- **Links cortos y ventas** (`lib/instagram/shortLinks.ts`, modelo `InstagramLink`): cada link del DM es `mgrtechno.com.ar/ig/<código>` (7 caracteres, uno por destino y por DM, `createInstagramLinks`). `app/ig/[code]/route.ts` suma el clic (no cuenta bots ni vistas previas: `userAgent().isBot`; `HEAD` no cuenta), deja la cookie `mgr-ig` con el código por 30 días y redirige (302) a la página con `utm_source=instagram&utm_medium=dm&utm_campaign=comentario`, así la medición propia lo ve igual. En el checkout, si está la cookie, `attributeOrderToInstagram` guarda en el pedido `instagram: { link, code, post, product }` y la cookie se borra (una venta por clic). Sólo vale en el mismo navegador donde se abrió el link (en general, el de Instagram).
- **Métricas** (pestaña *Métricas* de `/admin/instagram`, `?days=7|30|90`; `services/instagram/getInstagramMetrics.ts`, lógica pura en `lib/instagram/insights.ts`): por cada post publicado desde la tienda en el período, alcance, me gusta y guardados (de Instagram) y el embudo propio: comentarios con la palabra → DMs enviados → DMs con algún link abierto (y clics) → pedidos y facturado (pedidos con `instagram.post`, sin cancelados, fallidos ni reembolsados). Debajo, los últimos pedidos que vinieron de un link. Las métricas de Instagram se guardan en `InstagramPost.insights` con `refreshInstagramInsights` (posts de los últimos 90 días, hasta 60): me gusta y comentarios salen del post (`like_count`, `comments_count`) y alcance, vistas, guardados y compartidos de `GET /{media-id}/insights` (`reach,views,saved,shares`; `impressions` ya no existe desde la v22); si falla por una métrica, se piden de a una. Necesita el permiso `instagram_manage_insights`: si falta, el panel lo avisa y quedan sólo me gusta y comentarios. Un permiso nuevo se agrega en la app de Meta en dos lugares: el caso de uso (Permisos y funciones) y la configuración del inicio de sesión unificado (Inicio de sesión con Facebook para empresas → Configuraciones); si falta en la configuración, el token nuevo sale sin el permiso. Después se genera el token en "API setup with Unified login → Generar tokens de acceso" (`permissionHelp` arma el aviso). Se actualizan con el cron diario y con el botón "Actualizar métricas" (`POST /api/admin/instagram/insights`). Las otras pestañas: *Comentarios* (los últimos con la palabra) y *Configuración* (conexión, palabra, plantillas y hashtags).
- **Automático**: con `autoPublishDailyDeals`, el cron `/api/cron/instagram` (00:30 de Argentina, sólo para esto) publica el carrusel de las ofertas del día y actualiza las métricas de los posts; el cron horario de Invid reintenta la publicación si la oferta se generó tarde. No repite si ya hay un post de esa tanda.

### 6.9 Feeds y SEO
`app/{hardgamers,buscahard,bestgaming}.xml/route.ts` delegan en `lib/feeds/buildProductFeed.ts` (`buildProductFeedResponse(descripción, utmSource)`: los links llevan `?utm_source=<comparador>&utm_medium=comparador`; los de Google Merchant, `utm_source=google&utm_medium=shopping`, para la medición propia); `google-merchant-feed.xml` es propio (precio final, imagen de 1000 px, `quantity_to_sell_on_facebook`). Generan RSS con `g:*` (id, gtin, título, descripción, imagen optimizada, condición, disponibilidad, precio y precio de oferta, marca, mpn) para productos `publish` + `isAvailable`. Los feeds de comparadores incluyen los productos Outlet con `g:condition = refurbished`; Google Merchant los excluye (para Google `refurbished` es sólo restaurado profesionalmente). `revalidate = 3600`. `sitemap.ts` cubre productos y categorías.

### 6.10 Medición propia (analytics)
Visitas, productos vistos y agregados al carrito, guardados en Mongo (convive con Vercel Analytics y el Píxel de Meta).
- **Navegador** (`lib/analytics/track.ts`): `track(tipo, { productId })` manda el evento a `POST /api/track` con `sendBeacon`. Visitante anónimo (`localStorage` `mgr-vid`, id aleatorio) y visita (`mgr-session`): se corta tras 30 min sin actividad o al entrar de nuevo desde otro sitio o con un link con campaña (`isExternalEntry`). La visita guarda cómo llegó (sitio de origen, `utm_*`, `gclid`, `fbclid`) y lo manda en cada evento; el servidor lo usa sólo al crearla. Vistas de producto: una por producto y visita.
- **Eventos**: `page_view` (`PageViewTracker` en el layout de la tienda, en cada cambio de ruta o query), `product_view` (`ProductViewTracker` en la ficha) y `add_to_cart` (dentro de `addToCart` en `store/cart.ts`, sólo si realmente se sumó una unidad; ahí también se dispara el `AddToCart` del Píxel, así cuenta desde cualquier botón).
- **Servidor** (`app/api/track` → `services/analytics/recordTrackEvent.ts`): ignora bots (`userAgent().isBot`) y administradores logueados. Clasifica la página (`classifyPage`: home, producto, catálogo, búsqueda, categoría, ofertas, ofertas-del-dia, checkout, compra, cuenta, otra) y el origen (`classifySource`: directo, buscadores, publicidad paga, redes, comparadores/shopping, email, otros sitios; la tienda y Mercado Pago no cuentan como origen). Provincia y ciudad salen de los headers de Vercel (`x-vercel-ip-country-region`, `x-vercel-ip-city`); la IP no se guarda.
- **Colecciones**: `analytics_sessions` (una por visita: día de inicio en Argentina, canal, origen, campaña, página de entrada, dispositivo, país/provincia/ciudad, contadores y marcas `visitedDailyDeals`/`reachedCheckout`; se borran a los 365 días por índice TTL) y `analytics_daily` (contadores por día, evento, tipo de página y producto, sumados con `$inc`; no vencen). En `add_to_cart`, la página es desde donde se agregó.
- **Panel** `/admin/analytics` ("Visitas" en el menú; `services/analytics/getAnalyticsReport.ts`, cálculos puros en `lib/analytics/report.ts`): rango de 7, 30 o 90 días (`?days=`), en pestañas. *Resumen*: visitas, visitantes únicos, páginas por visita, visitas a ofertas del día, gráfico por día y recorrido (vieron un producto → agregaron → checkout) junto a los pedidos web del período. *Orígenes*: canales con sus orígenes principales, provincias, ciudades, dispositivos y campañas (`utm_campaign`). *Productos*: más vistos, agregados o vendidos (`?sort=views|adds|units`) con % vistas → carrito y carrito → compra (vendidas = unidades en pedidos web no cancelados del período) y desde qué página se agrega. *Búsquedas*: lo más buscado y las búsquedas sin resultados. *Ofertas del día*: visitas a la sección, vistas de la página, agregados desde ahí y sus productos.
- **Búsquedas**: `SearchTracker` en `ProductsView` manda `search` con lo buscado y `pagination.totalItems` (resultados con stock), una vez por término y visita; no cuenta el autocompletado. Se guardan en `analytics_search_daily` por día y término normalizado (`normalizeSearchTerm`), con `zeroResults`. No vencen.
- **Sin stock y con visitas** (pestaña Productos): productos vistos en el período que hoy tienen `availableStock <= 0` (sin combos), por vistas. Se calcula al leer, con el stock actual.
- **Resumen diario en Discord**: el cron `GET /api/cron/analytics-digest` (08:00 de Argentina, 11:00 UTC; `CRON_SECRET`) manda las visitas de ayer con la comparación contra el promedio de los 7 días anteriores (sólo días con datos), el origen principal, pedidos web, visitas a ofertas del día, los 3 más agregados y hasta 5 búsquedas sin resultados (`notifyAnalyticsDigest` + `buildAnalyticsDigest`). Si ayer no hubo visitas no avisa. Se apaga en `/admin/settings` → "Visitas" (`analyticsDigestEnabled` en `StoreSettings`, por defecto prendido; `PUT /api/admin/settings/analytics`).

---

## 7. Referencia de la API

Todas las rutas `/api/admin/*` y `/api/afip/*` requieren `role = administrator` (aplicado en `proxy.ts`). Respuestas de error: `{ error: string }`.

### Públicas / cliente
| Método | Ruta | Función |
|---|---|---|
| POST | `/api/auth/register` | Alta de `Customer` + `User` |
| POST | `/api/auth/magic-link` | Envía enlace de acceso (JWT 15 min) por email |
| POST | `/api/auth/forgot-password` | Genera `ResetToken` (1 h) y envía email |
| POST | `/api/auth/reset-password` | Cambia contraseña con token |
| `*` | `/api/auth/[...nextauth]` | NextAuth |
| PUT | `/api/account/profile` | Actualiza perfil/facturación (sesión) |
| PUT | `/api/account/password` | Cambia contraseña (sesión) |
| POST | `/api/shipping` | Cotiza envío `{postcode, items[{id,quantity}], shippingMethod}` |
| POST | `/api/checkout` | Crea pedido (+ preferencia MP si corresponde) |
| GET | `/api/products/search` | Búsqueda para autocompletar |
| POST | `/api/track` | Evento de la medición propia (vista de página, de producto, agregado al carrito) |
| GET | `/api/public/vouchers/[voucherId]/download` | Descarga con token HMAC |
| POST | `/api/webhooks/mercadopago` | Notificación de pago (fuera del proxy) |

### Admin
| Método | Ruta | Función |
|---|---|---|
| POST | `/api/admin/products` | Crear producto |
| POST | `/api/admin/products/quick` | Alta rápida desde una compra (`costPrice` sin IVA en la `currency` de la compra; sin `regularPrice` se calcula: costo en pesos + IVA + margen objetivo de la categoría) |
| PUT / PATCH / DELETE | `/api/admin/products/[id]` | Editar / edición parcial / borrar |
| POST | `/api/admin/products/[id]/duplicate-to-outlet` | Clonar como Outlet |
| POST | `/api/admin/categories` · PUT/DELETE `/[id]` | Categorías |
| PUT | `/api/admin/categories/menu` | Orden del menú y accesos directos (`{ order: [id], navIds: [id] }`) |
| GET/POST | `/api/admin/brands` | Marcas |
| GET/POST | `/api/admin/customers` | Clientes |
| GET/POST | `/api/admin/suppliers` | Proveedores |
| POST | `/api/admin/orders` | Pedido manual |
| PUT | `/api/admin/orders/[id]` | Cambiar estado / estado de pago |
| POST | `/api/admin/orders/[id]/payments` | Registrar pago |
| PATCH / DELETE | `/api/admin/orders/[id]/payments/[paymentId]` | Editar / borrar pago |
| POST | `/api/admin/orders/[id]/allocate` | Asignar inventario |
| POST | `/api/admin/orders/[id]/vouchers/generate` | Emitir comprobante |
| POST | `/api/admin/orders/[id]/vouchers/[voucherId]/regenerate` | Regenerar PDF |
| POST | `/api/admin/orders/[id]/vouchers/[voucherId]/send-email` | Enviar por email |
| GET | `/api/admin/vouchers/[voucherId]/download` | Descargar PDF |
| POST | `/api/admin/purchases` · PUT/DELETE `/[id]` | Compras |
| POST | `/api/admin/purchases/[id]/receive` | Recepcionar |
| GET/POST | `/api/admin/quotes` · GET/PUT/DELETE `/[id]` | Presupuestos |
| POST | `/api/admin/quotes/[id]/convert` | Convertir a pedido |
| GET | `/api/admin/quotes/[id]/pdf` | PDF |
| GET | `/api/admin/distributors/search` | Comparador |
| GET/POST | `/api/admin/products/[id]/distributor-links` · DELETE `/[linkId]` | Vínculos del producto con distribuidores |
| GET | `/api/admin/products/[id]/distributor-links/suggestions` | Coincidencias por part number / EAN |
| POST | `/api/admin/distributors/links/auto` | Vinculación automática con Invid y AIR |
| POST | `/api/admin/pricing/dollar/apply` | Aplicar el ajuste por dólar (`{ rate, productIds, adjustmentId? }`, máx. 100 por tanda) |
| POST | `/api/admin/pricing/dollar/undo` | Deshacer un ajuste (`{ id }`; repetir mientras `remaining` > 0) |
| PUT | `/api/admin/pricing/dollar/settings` | Qué productos siguen al dólar |
| POST | `/api/admin/pricing/apply` | Aplicar precios desde la revisión (`{ updates: [{ productId, price }] }`, máx. 500) |
| PUT | `/api/admin/pricing/settings` | Márgenes generales y redondeo |
| PUT | `/api/admin/pricing/category-margins` | Márgenes por categoría (`{ categories: [{ id, targetMarginPercent, minMarginPercent }] }`) |
| POST | `/api/admin/pricing/refresh-costs` | Actualizar ahora los costos de Elit y NewBytes |
| GET | `/api/cron/distributor-prices` | Cron diario: costos de Elit/NewBytes, aviso a Discord y sugerencias de vínculo (`CRON_SECRET`) |
| POST | `/api/admin/pricing/link-suggestions` | Buscar sugerencias de vínculo ahora |
| DELETE | `/api/admin/pricing/link-suggestions/[id]` | Descartar una sugerencia de vínculo |
| PUT | `/api/admin/daily-deals/settings` | Guardar la configuración de las ofertas del día |
| POST | `/api/admin/daily-deals/preview` | Simular el sorteo de hoy con la configuración enviada (no cambia precios) |
| POST | `/api/admin/daily-deals/today` | Oferta de hoy: `{ action: "generate" \| "regenerate" \| "cancel" }` |
| DELETE | `/api/admin/daily-deals/today/items/[productId]` | Sacar un producto de la oferta de hoy |
| PUT | `/api/admin/instagram/settings` | Configuración de Instagram (palabra, plantillas, hashtags, publicación automática) |
| GET | `/api/admin/instagram/draft` | Borrador de un post: `?kind=product&productId=…` o `?kind=daily_deal` |
| GET | `/api/admin/instagram/image` | Vista previa PNG de la imagen: `?productId=…&variant=product|daily_deal` |
| POST | `/api/admin/instagram/publish` | Publica: `{ kind: "product", productId, caption }` o `{ kind: "daily_deal", caption }` |
| POST | `/api/admin/instagram/verify` | Verifica la conexión (qué cuenta corresponde al token) |
| POST | `/api/admin/instagram/subscribe` | Suscribe la cuenta a los avisos de comentarios del webhook |
| GET/POST | `/api/webhooks/instagram` | Webhook de Meta: verificación y comentarios nuevos (respuesta por DM) |
| GET | `/api/cron/daily-deals` | Cron 00:00 (Argentina): termina la oferta de ayer y genera la de hoy (`CRON_SECRET`) |
| GET / PUT | `/api/admin/settings` | Leer / guardar configuración de la tienda (`{ mercadoPagoSurchargePercent }`) |
| POST/GET | `/api/admin/cloudinary/sign` | Firma de subida directa a Cloudinary |
| POST | `/api/admin/upload` | Subida de archivos |
| GET | `/api/afip/auth`, `/api/afip/test-auth` | Diagnóstico de autenticación AFIP |
| POST | `/api/afip/padron` | Consulta padrón por CUIT |
| GET | `/api/afip/wsfe/last-voucher` | Último comprobante autorizado |

---

## 8. Frontend: tienda y panel

### Tienda (`app/(store)`)
Home (carrusel, categorías, ofertas, novedades — ISR 12 h) · `/productos` y `/productos/categoria/[category]` y `/productos/ofertas` · `/productos/[slug]` · `/checkout` (+ `/checkout/success`) · `/mi-cuenta` · `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/verify` · páginas informativas. Componentes en `components/{home,products,productCard,checkout,account,layout,seo,skeletons,ui}`. Estado de carrito en `store/cart.ts`.

### Panel (`app/admin`)
`dashboard` (ventas/ingresos por mes, KPIs; `services/graphs`) · `orders` · `quotes` · `products` (+ pendientes de revisión) · `categories` · `customers` · `purchases` · `comparator` · `settings` (recargo de Mercado Pago). Componentes en `components/admin`, gráficos en `components/graphs`.

---

## 9. Integraciones externas

| Servicio | Uso | Código | Variables |
|---|---|---|---|
| Mercado Pago | Preferencia + webhook firmado | `app/api/checkout`, `app/api/webhooks/mercadopago`, `lib/mercadopago` | `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` |
| Andreani | Cotización por CP/peso/volumen/valor | `lib/andreani.ts` | `ANDREANI_CONTRATO`, `ANDREANI_CLIENTE` |
| Vía Cargo | Cotización en vivo | `lib/viaCargoLive.ts` | — |
| AFIP | WSAA, WSFEv1, Padrón | `lib/afip/**` | `AFIP_CUIT`, `AFIP_CERT_BASE64`, `AFIP_KEY_BASE64`, `AFIP_POINT_OF_SALE` (opcional, def. 5) |
| Cloudinary | Imágenes y PDFs | `lib/cloudinary.ts` | `CLOUDINARY_CLOUD_NAME`, `_API_KEY`, `_API_SECRET` |
| Resend | Emails (`lib/email.ts`) | | `RESEND_API_KEY` |
| Discord | Aviso de venta nueva | `lib/notifications/discord` | `DISCORD_WEBHOOK_URL` |
| Elit / NewBytes / Invid / AIR | Catálogos mayoristas | `services/distributors` | `ELIT_USER_ID`, `ELIT_TOKEN`, `NEWBYTES_USER`, `NEWBYTES_PASSWORD`, `INVID_USER`, `INVID_PASSWORD`, `AIR_IMPORT_TOKEN` (y `AIR_USER`/`AIR_PASSWORD` en la PC que sube la lista) |
| Meta Pixel / Vercel Analytics | Tracking | `components/Meta*.tsx` | `NEXT_PUBLIC_META_PIXEL` |

Emails existentes (`lib/email.ts`): confirmación de pedido, pago confirmado, enviado, listo para retirar, completado, cancelado, factura/comprobante fiscal (`sendFiscalInvoiceEmail`), reset de contraseña y magic link.

---

## 10. Configuración y despliegue

**Variables de entorno** (sólo nombres; los valores no deben versionarse):
`MONGODB_URI`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` (clave secreta de webhooks del panel de MP), `AFIP_CUIT`, `AFIP_CERT_BASE64`, `AFIP_KEY_BASE64`, `AFIP_POINT_OF_SALE` (opcional, def. 5), `ANDREANI_CONTRATO`, `ANDREANI_CLIENTE`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `DISCORD_WEBHOOK_URL`, `BANK_NAME`, `BANK_OWNER`, `BANK_OWNER_CUIT`, `BANK_ALIAS`, `BANK_CBU`, `ELIT_USER_ID`, `ELIT_TOKEN`, `NEWBYTES_USER`, `NEWBYTES_PASSWORD`, `INVID_USER`, `INVID_PASSWORD`, `AIR_USER`, `AIR_PASSWORD` (intranet de AIR; sólo en la PC de `tools/air-upload`), `AIR_IMPORT_TOKEN` (subida de la lista de AIR), `CRON_SECRET` (Vercel Cron), `NEXT_PUBLIC_META_PIXEL`, `GOOGLE_VERIFICATION`, `MAINTENANCE_MODE`, `PROXY_URL`, `PROXY_USER`, `PROXY_PASS`, `CHROME_EXECUTABLE_PATH`, `VERCEL` (la define la plataforma).

**Comandos**: `npm run dev | build | start | lint`; `npm test` (Vitest, tests unitarios en `tests/`, sin base de datos; un archivo: `npx vitest run tests/pricing.test.ts`; por nombre: `npx vitest run -t "getShippingModifier"`). Scripts sueltos con `npx tsx scripts/<archivo>.ts` (la carpeta `scripts/` está en `.gitignore`).

**Despliegue en Vercel**: `next.config.ts` declara `serverExternalPackages: ["@sparticuz/chromium","puppeteer-core"]` y `outputFileTracingIncludes` para empaquetar el binario de Chromium; sin esto fallan los PDFs. `images.remotePatterns` autoriza los dominios de imágenes (propio, Cloudinary, AFIP, Elit, NewBytes, Invid).
**Salida a internet con IP fija**: si `PROXY_URL` está definido, `instrumentation.ts` instala un `ProxyAgent` global de undici (necesario para servicios que exigen IP autorizada, p. ej. AFIP/Andreani).

---

## 11. Guía para ampliar el sistema

**Nuevo endpoint admin**: crear `app/api/admin/<recurso>/route.ts` → `connectDB()` → validar con Zod (`lib/validators`) → delegar en `services/<dominio>` → responder con el DTO del mapper. La protección de rol ya la aplica `proxy.ts` por prefijo.

**Nuevo estado de pedido**: agregarlo en `models/Order.ts` (enum), `constants/status.ts` (etiquetas), la lógica de transición en `app/api/admin/orders/[id]/route.ts` y, si dispara email, en `lib/email.ts`. Revisar el efecto sobre stock (cancelaciones).

**Nuevo método de pago**: enum en `models/Payment.ts` y en los esquemas Zod (`createOrderSchema`, `createAdminOrderSchema`, `orderPaymentSchema`), recargo en `createOrder` si corresponde, instrucciones en `checkout/success` y emails.

**Nuevo método de envío**: enum en `Order.shippingMethod`, esquemas Zod (ecommerce y admin), opciones de `OrderForm`, `services/shipping/quoteShipping.ts`; si es cotizable, agregarlo a `QUOTABLE_SHIPPING_METHODS` en `app/api/checkout/route.ts`, y si tiene costo fijo, forzarlo en `createOrder`.

**Nuevo parámetro configurable desde el panel**: campo en `models/StoreSettings.ts`, `types/shared/settings.ts`, `lib/validators/storeSettingsSchema.ts`, `getStoreSettings` (valor por defecto) y `StoreSettingsForm`. En servidor leerlo con `getStoreSettings()`; en cliente con `useStoreSettings()`.

**Nuevo atributo de producto filtrable**: definirlo en `Category.attributeDefinitions` (o presets en `constants/hardwareAttributePresets.ts`); el filtrado lo resuelve `extractAttributeFilters` + `getCatalogProducts`.

**Nuevo distribuidor**: agregar su cliente y normalización a `getDistributorProducts.ts`, sumar su campo al modelo `ComparatorCategory` (y al formulario de `/admin/comparator/categories`), y su host a `images.remotePatterns` si trae imágenes.

**Nuevo feed**: `app/<nombre>.xml/route.ts` con `revalidate = 3600` que devuelva `buildProductFeedResponse("…")`; si el destino pide campos distintos, extender `lib/feeds/buildProductFeed.ts` con opciones.

**Nueva numeración correlativa**: `getNextSequence("<clave>", valorInicialOpcional)` + `formatSequence(prefijo, seq)` de `lib/counters/getNextGenericNumber.ts`.

**Nuevo tipo de comprobante**: `Voucher.type`, prefijo en `generateVoucherNumber`, reglas en `validateVoucherGeneration`, template en `lib/pdf/templates` y, si es fiscal, `buildInvoiceRequest` (códigos de comprobante AFIP).

**Mover stock**: siempre vía `updateProductStock` dentro de una transacción, y llamar a `revalidateProductsCache()` después de commitear cambios visibles en el catálogo.

**Ideas naturales de extensión** (no implementadas): reporte de margen usando `InventoryItem.unitCost`, múltiples depósitos (`InventoryItem.location` ya existe), garantías por serie, notas de crédito automáticas al reembolsar, tests de integración sobre `createOrder`/`receivePurchase` (con `mongodb-memory-server` en replica set), panel de usuarios/roles.

---

## 12. Deuda técnica y defectos conocidos

### 12.1 Resueltos (rama `fix/deuda-tecnica-12`, 2026-10-22)

| # | Problema | Solución |
|---|---|---|
| 1 | Recargo MP: el front mostraba ×1,25 y el back cobraba ×1,10 | `applyPaymentSurcharge` única, porcentaje configurable en `/admin/settings` (def. 25 %) |
| 2 | Costo de Andreani/Vía Cargo tomado del front | Recotización en `app/api/checkout`; 503 si falla |
| 3 | El descuento de envío gratis se aplicaba dos veces (front y back) | El front envía el costo base; regla única `getShippingModifier` |
| 4 | Webhook MP sin validar firma ni `datePaid` | `x-signature` con `MP_WEBHOOK_SECRET`, control de monto, `paidAt`/`datePaid`, `pending → processing` |
| 5 | `POST /payments` no recalculaba el estado | Validación Zod + `recalculateOrderPaymentStatus` + email |
| 6 | `recalculateOrderPaymentStatus` no actualizaba `paidAmount`/`remainingAmount` | Ahora los actualiza; regla única `computePaymentStatus` |
| 7 | Enums desalineados (`cod`; envíos `delivery`/`other` del pedido manual hacían fallar el alta) | Alineados con los modelos; el form ofrece Envío local y Vía Cargo |
| 8 | QR AFIP leía `document.type` (siempre DNI) y CUIL se facturaba como 99 | `getAfipDocument` compartido por factura y QR (CUIL = 86) |
| 9 | Punto de venta 5 fijo en el XML y en el diagnóstico | `AFIP_POINT_OF_SALE` |
| 10 | Logs del sobre SOAP (token/sign) y de la URL de magic link | Eliminados |
| 11 | Número de comprobante interno `PREFIJO-Date.now()` | Correlativo por tipo con `Counter` |
| 12 | `convertQuoteToOrder` creaba pedidos inválidos y no reservaba stock | Delegado en `createAdminOrder`, en una transacción con la marca del presupuesto |
| 13 | `createAdminOrder`: IVA 21 %, sin `taxTotal`/`paidAmount`/`remainingAmount`, campos fuera del esquema | Corregido |
| 14 | Número de presupuesto no atómico | `Counter` `quote_1`, continúa desde el último existente |
| 15 | Faltaban `partial` y `failed` en `constants/status.ts` | Agregados |
| 16 | `SyncButton` llamaba a `/api/sync/*` inexistente | Eliminado |
| 17 | `generateProductSearch` escribía campos inexistentes | Eliminado (la búsqueda usa Atlas Search) |
| 18 | `InventoryItem.saleId` con `ref: "Sale"` | `ref: "Order"` |
| 19 | Tres feeds duplicados (y BuscaHard con la descripción de BestGaming) | `lib/feeds/buildProductFeed.ts`, con escape XML |
| 20 | Redirect duplicado y comentarios con mojibake en `next.config.ts` | Corregido |
| 21 | Sin tests | Vitest + 22 tests unitarios (`npm test`) |

Decisión de negocio documentada (sin cambio de comportamiento): en el checkout de invitado, si el email ya tiene cuenta, el pedido se asocia a ese cliente sin pedir login.

### 12.2 Resueltos (rama `fix/deuda-tecnica-12-2`, 2026-10-22)

| # | Problema | Solución |
|---|---|---|
| 1 | La ficha del admin derivaba el estado de pago con otra regla (`getOrderPaymentStatus`) y `PUT /orders/[id]` permitía fijar `paid` sin pago | La ficha usa `order.paymentStatus`; el `PUT` rechaza `paymentStatus`; `advanceOrderStatusIfPaid` compartido |
| 2 | El checkout respondía 500 "Error interno" ante sin stock / producto no disponible | `BusinessError` → 409 con el motivo |
| 3 | Si fallaba el email de confirmación, el checkout respondía 500 con el pedido ya creado (y sin preferencia de MP) | Email no bloqueante |
| 4 | El pedido manual enviaba un `document` que `Order` no guarda | Se quitan tipo/número; la fecha se guarda como `createdAt` (`orderDate`) |
| 5 | Las IPN de MP (sin firma) se rechazaban con 401 | Se procesan re-consultando el pago; también se leen `topic`/`id` de la query |
| 6 | Outlet publicado en Google Merchant como `refurbished` | Excluido de Google; los comparadores siguen igual |
| 7 | `npm audit`: 38 vulnerabilidades (2 críticas) | next 16.4.2, next-auth 4.24.15, tiptap 3.32, `npm audit fix` |

### 12.3 Pendientes
1. **`node-forge`** (high, sin parche): la falla está en *verificar* firmas RSA PKCS#1; el proyecto sólo la usa para *firmar* el TRA de AFIP (`lib/afip/auth/wsaa.ts`), así que no aplica. Revisar cuando haya versión corregida.
2. **`braces`** (high) en dependencias de desarrollo de `eslint-config-next`; no llega a producción. `npm audit fix --force` propone bajar a `eslint-config-next@14`: no aplicar.

## 13. Glosario
- **Combo / bundle**: producto compuesto de otros productos simples con precio de oferta propio.
- **Outlet**: unidad con falla o usada, con su propio producto y `defectDescription` por unidad.
- **PC Armada**: pedido manual con componentes a medida; se trata como ítem con `bundleComponents` explícitos.
- **Reserva**: stock apartado al crear el pedido (`reservedStock`).
- **Asignación**: vincular unidades físicas (`InventoryItem`) a un pedido pagado; consume stock real.
- **Serializado**: producto que se controla por número de serie.
- **CAE**: Código de Autorización Electrónico de AFIP.
- **WSAA / WSFE**: servicios web de AFIP de autenticación y de facturación electrónica.
- **TRA**: Ticket de Requerimiento de Acceso firmado que se canjea por token+sign.
- **Magic link**: enlace de un solo uso (JWT 15 min) para iniciar sesión sin contraseña.
- **Distribuidor / mayorista**: Elit, NewBytes, Invid, AIR.
