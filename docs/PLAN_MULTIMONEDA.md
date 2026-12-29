# Plan: pesos y dólares en todo el flujo de trabajo

Estado: aprobado el 2026-12-29. PR 1 publicado (#150); PR 4 (presupuestos, #151) y PR 2 (pantallas de costos, #152) publicados; PR 3 (distribuidores y alta rápida, #153); PR 5 (ajuste manual por dólar, #154) y PR 6 (ajuste automático, apagado por defecto) en revisión.

## Reglas

1. **Se vende siempre en pesos.** Pedidos, pagos, Mercado Pago, AFIP y feeds no cambian.
2. **Un costo guarda su moneda original y su equivalente en pesos.** Nunca un número suelto.
3. **Hay dos costos en pesos, y cada uno responde una pregunta distinta:**
   - **histórico** (dólar del día de la compra): cuánto gané, vendí bajo costo, cuánto perdí en una baja;
   - **de reposición** (dólar de hoy): a cuánto tengo que vender para poder reponerlo.
4. **Un dólar sin cotización es un error**, no "cotización 1".
5. **El catálogo sólo cambia si se activa el ajuste por dólar** (parte 3).

## Qué encontró la revisión

### Errores actuales

| # | Dónde | Qué pasa |
|---|---|---|
| 1 | `receivePurchase` | El costo de una compra en USD entra al inventario en dólares y se lee como pesos. Afecta revisión de precios, stock a rotar, costos de presupuestos, conteos, "vendido bajo costo" y estadísticas de RMA. |
| 2 | `QuoteForm` | En un presupuesto en USD, los productos del catálogo y de distribuidores se agregan con su precio **en pesos**. Al convertirlo en pedido se multiplica por la cotización. Cambiar la moneda tampoco convierte los ítems ya cargados. |
| 3 | `createQuote`, `updateQuote`, `convertQuoteToOrder` | Un presupuesto en USD acepta cotización 1 y se convierte en un pedido con dólares como si fueran pesos. |
| 4 | `QuotesTable` | El listado muestra todos los totales con `$`, aunque sean en USD. |
| 5 | `QuickProductModal`, `createQuickProduct` | El campo dice "Costo ($ / USD)" sin elegir moneda. Si no se carga precio de venta, usa el costo como precio: un costo de USD 100 crea un producto a $100, sin IVA ni margen (queda pendiente de revisión, no publicado). |

### Información que se pierde

| # | Dónde | Qué pasa |
|---|---|---|
| 6 | Vínculos de Elit y NewBytes | Su costo es en USD, pero se guarda sólo en pesos. Queda con el dólar del día en que se consultó. |
| 7 | `ExchangeRate` | Guarda sólo la última cotización, sin historial. |
| 8 | Compras | La cotización precargada es la de hoy, aunque la factura sea de otro día. Después de recibirla no se puede corregir. |
| 9 | Notas de crédito de proveedores (RMA) | El monto no tiene moneda. |
| 10 | Lotes sumados por conteo | Copian el costo sin guardar de qué compra viene. |
| 11 | Stock a rotar, "Reposición más barata" | Compara pesos de fechas distintas: si sube el dólar, tapa una baja real del precio en USD. |

### Lo que ya funciona bien

- Invid, AIR y PCMODD se guardan en USD y se convierten con el dólar vigente.
- Las alertas de presupuestos distinguen cambio de costo y cambio de dólar.
- Tienda, checkout, Mercado Pago, AFIP y feeds trabajan sólo en pesos.

---

## Parte 1: costos y compras

### PR 1: base común y costo del inventario (amplía el #150)

- **`lib/money/`**, único lugar donde se convierte:
  - tipo `Money` (`ARS | USD`), conversión, redondeo y formato (`$` / `US$`);
  - `historicalCost(lote)` y `replacementCost(lote, dólarDeHoy)`;
  - reemplaza a `convertToArs` y a los formatos repetidos en cada componente.
- **`InventoryItem`** suma `costCurrency`, `originalUnitCost` y `costExchangeRate`. `unitCost` sigue existiendo y pasa a ser siempre el histórico en pesos, así las pantallas actuales no se rompen.
- Copian los cuatro datos juntos: `receivePurchase`, `updateSerial`, `supplierRma` y `resolveStockCount`.
- **Historial de cotizaciones** (`exchange_rate_history`, una por día: la de las **17 hs** de Argentina), que se completa con el cron horario. Para días anteriores se consulta argentinadatos.com.
- **Compras:**
  - precarga la cotización de la **fecha del comprobante**, no la de hoy;
  - "Corregir cotización" en compras ya recibidas: actualiza la compra y el costo en pesos de sus lotes en una transacción;
  - `Supplier.defaultCurrency`, para que la compra arranque en la moneda del proveedor;
  - el listado muestra también el equivalente en pesos.
- **Script:** `fix-inventory-usd-cost.ts` completa los campos nuevos en el inventario existente.

Resuelve 1, 7, 8 y 10.

### PR 2: pantallas que usan el costo

- **Revisión de precios:** último costo de compra en ambas monedas y a dólar de hoy.
- **Stock a rotar:** "Reposición más barata" compara a dólar de hoy en ambos lados. La plata parada se muestra en costo histórico y de reposición.
- **Ficha del serial:** costo original, cotización y pesos.
- **RMA:** moneda y cotización en la nota de crédito del proveedor; las estadísticas suman en pesos.
- "Vendido bajo costo" y bajas por conteo siguen con el costo histórico.

Resuelve 9 y 11.

### PR 3: distribuidores y alta rápida

- Los vínculos de Elit y NewBytes guardan costo en USD y cotización del distribuidor. Se muestra su precio en pesos tal como lo informan, que es lo que cobran.
- Los avisos de cambio de costo distinguen "subió el producto" de "subió el dólar".
- **Alta rápida:** toma la moneda de la compra, y si falta el precio de venta lo calcula con costo en pesos + IVA + margen objetivo. Sigue pendiente de revisión.

Resuelve 5 y 6.

---

## Parte 2: presupuestos

### PR 4: presupuestos en ambas monedas

- La cotización se precarga con la del BNA y no se acepta 1 en USD (formulario, servidor y conversión).
- Al agregar un producto a un presupuesto en USD, su precio se convierte.
- Al cambiar la moneda, se convierten precios y descuentos ya cargados, con aviso previo.
- El listado muestra cada total en su moneda.
- Para productos propios se ofrecen el costo histórico y el de reposición.
- Al convertir en pedido, se confirma la cotización: la del presupuesto o la de hoy.
- **Presupuestos en USD existentes:** script de sólo lectura que lista los sospechosos (cotización 1, o precios que parecen pesos). Se corrigen a mano, porque el monto que se le pasó al cliente no se puede adivinar.

Resuelve 2, 3 y 4.

---

## Parte 3: precios del catálogo según el dólar (opcional)

### PR 5: ajuste manual

- **Qué productos participan:** apagado por defecto. Se activa en general, por categoría (heredable, como los márgenes) o por producto.
- **Cálculo:** cada producto guarda su precio base y el dólar de ese momento.
  - `precio nuevo = precio base × dólar de las 17 hs ÷ dólar base`: una sola cotización por día, no varía durante el día. Con el redondeo de la revisión de precios;
  - siempre parte del base, así los redondeos no se acumulan;
  - si se cambia el precio a mano o desde la revisión, ese pasa a ser el nuevo base.
- **Pantalla `/admin/comparator/dollar`:** simulación con precio actual, nuevo, diferencia y margen resultante. Se aplica todo o una selección.
- **Historial con "Deshacer":** sólo revierte los precios que no se tocaron después.
- **Casos especiales:**
  - ofertas propias: se ajustan junto con el precio normal;
  - ofertas del día: esperan a que termine la oferta;
  - combos: el precio normal ya sale de sus componentes; se ajusta también su precio de oferta, porque si no una baja podría despublicarlos;
  - PC armada: no participa.

### PR 6: ajuste automático

- **Modos:** apagado / avisar por Discord / aplicar solo.
- **Configuración:** variación mínima para ajustar (sugerido 3 %).
- **Si el dólar baja**, sólo propone la baja: nunca la aplica solo.
- **Freno de seguridad:** si el dólar varió más de un máximo (sugerido 10 %), no aplica nada y avisa. Protege de un dato erróneo de la fuente.
- **Cuándo corre:** una vez por día, con la cotización de las 17 hs. Los productos en oferta del día se ajustan cuando termina la oferta.
- Un pedido ya creado conserva su precio.

---

## Orden y dependencias

| Paso | Depende de | Script para correr |
|---|---|---|
| #149 (cotización en compras) | — | `fix-purchases-usd-rate.ts` |
| PR 1 | #149 | `fix-inventory-usd-cost.ts`, después de publicarlo |
| PR 2 | PR 1 | — |
| PR 3 | PR 1 | — |
| PR 4 | PR 1 | listado de presupuestos sospechosos |
| PR 5 | PR 1 | — |
| PR 6 | PR 5 | — |

Cada PR se puede publicar solo. PR 4 conviene adelantarlo si se están haciendo presupuestos en USD, porque hoy generan pedidos con montos mal.

**Tests en cada PR:** conversión y redondeo, costo histórico y de reposición, compra en USD de punta a punta, conversión de presupuestos, y ajuste de precios (sin acumulación de redondeo, ofertas, combos, freno y deshacer).

## Decisiones (2026-12-29)

1. **Ajuste de precios:** se empieza con el manual (PR 5); el automático queda para después.
2. **Si baja el dólar:** sólo se propone bajar los precios.
3. **Cotización del catálogo:** oficial BNA venta de las 17 hs, una vez por día.
4. **Presupuesto en USD que se convierte en pedido:** la cotización de ese día por defecto, con opción de respetar la del presupuesto.

## Fuera de alcance

- Cobrar o facturar en dólares.
- Otras monedas.
- Cuenta corriente y pagos a proveedores: hoy el sistema no los registra. Si se agregan, necesitan diferencia de cambio.
