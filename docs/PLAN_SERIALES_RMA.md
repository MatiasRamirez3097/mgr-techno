# Plan: trazabilidad de seriales y gestión de RMA

## Lo que ya existe

- `Product.hasSerialNumber` marca los productos serializados.
- `InventoryItem` guarda una unidad por serial: `serialNumber` (único global), `purchaseId`, `saleId`, `unitCost`, `status` (`available | reserved | sold | defective`).
- `receivePurchase` exige un serial por unidad al recibir una compra y rechaza duplicados.
- `allocateInventoryToOrder` elige seriales (FIFO o a mano), los marca `sold` y les pone `saleId`. También funciona con combos (`componentProductId`).
- Los PDF de pedido y factura imprimen `S/N: ...`.

## Lo que falta

1. **No hay búsqueda por serial**: el dato está, pero no hay pantalla para consultarlo.
2. **No hay historial**:
   - `reverseInventoryAllocation` vuelve el serial a `available` y borra `saleId`, así que se pierde a quién se vendió.
   - No se registra cuándo se asignó ni quién lo hizo.
3. **Seriales sin normalizar**: `"abc 123"` y `"ABC123"` cuentan como distintos, y la búsqueda falla por mayúsculas o espacios.
4. **No hay garantías**:
   - Ni el producto ni la compra guardan meses de garantía (el pre-save comentado de `InventoryItem` lo preveía).
   - No se puede saber si un serial está en garantía con el cliente o con el proveedor.
5. **No hay forma de corregir**:
   - Un serial mal tipeado no se puede editar.
   - Tampoco se pueden cargar seriales a stock que ya existía antes de marcar el producto como serializado.

---

## Parte 1: seguimiento de seriales

### PR 1: historial de movimientos y serial normalizado

- **Modelo `SerialEvent`** (colección `serial_events`):
  - campos: `inventoryItemId`, `productId`, `serialNumber`, `type`, `orderId?`, `purchaseId?`, `rmaId?`, `actor`, `note`, `at`;
  - `type` puede ser `received | allocated | allocation_reverted | edited | marked_defective | rma_*`;
  - índices `{ inventoryItemId, at }` y `{ orderId }`.
- **Dónde se escriben los eventos**, dentro de la misma transacción:
  - `receivePurchase` → `received`;
  - `allocateInventoryToOrder` → `allocated`;
  - `reverseInventoryAllocation` → `allocation_reverted`, guardando el pedido que se revirtió. Así el historial conserva la venta anulada aunque `saleId` vuelva a null.
- **`InventoryItem.serialNormalized`**:
  - mayúsculas, sin espacios ni guiones, con índice;
  - lo calcula un helper `normalizeSerial()` en `lib/inventory/serial.ts`, que se usa al recibir y al buscar;
  - el chequeo de duplicados pasa a usarlo.
- **Script de backfill** (`scripts/`), que el usuario corre una vez:
  - completa `serialNormalized`;
  - reconstruye eventos `received` (con `purchase.receivedAt`) y `allocated` (con la fecha de pago o de creación del pedido), marcados `reconstructed: true`.
- **Tests**: normalización y armado de la línea de tiempo.

### PR 2: búsqueda y ficha del serial

- **Servicio `getSerialTrace(query)`**: busca por serial normalizado, exacto o por prefijo, y devuelve:
  - **producto**: nombre, SKU, marca, foto;
  - **compra**: número, proveedor, fecha de recepción, comprobante del proveedor, costo unitario y moneda;
  - **venta**: pedido, fecha, cliente (nombre, documento, contacto), canal (web, admin o venta pendiente) y factura AFIP si existe;
  - **estado actual** y **línea de tiempo** con los `SerialEvent`;
  - **garantía**: días restantes con el cliente y con el proveedor (ver PR 3; mientras tanto, sólo las fechas).
- **Página `/admin/inventory/serials`**:
  - buscador con foco automático, que sirve con lector de códigos y con el escáner del celular de `/admin/scan`;
  - si hay un solo resultado, muestra la ficha; si hay varios, una lista.
- **Búsqueda inversa**: desde un cliente o un pedido, ver los seriales que se le vendieron.
- **Links cruzados**:
  - detalle de pedido y de compra → ficha del serial;
  - ficha de producto → seriales del producto con su estado (en stock, vendidos, en RMA, defectuosos).
- **Entrada en el sidebar**: "Seriales", dentro de Inventario.

### PR 3: garantías y correcciones

- **Garantías**:
  - garantía al cliente: `StoreSettings.defaultWarrantyMonths` (12) más `Product.warrantyMonths` opcional (por ejemplo, 6);
  - la garantía del proveedor (`Supplier.warrantyMonths`) pasa al PR 5: hoy los proveedores no tienen pantalla de edición y es ahí donde se usa.
- **Editar un serial mal cargado**: guarda un evento `edited` con el valor anterior. Sólo se permite si no queda duplicado.
- **Marcar defectuoso o volver a disponible**, con motivo. Esto ajusta `availableStock` y `totalStock` igual que hoy.
- **PR 3b** (hecho): escanear el serial en ventas pendientes (opcional). Queda guardado en la venta y se preselecciona al asignar inventario al pedido.
- **Regularizar stock sin serial**: para un producto que pasa a serializado y tiene lotes, cargar los seriales de las unidades que hay en el local. Convierte el lote en N `InventoryItem`, sin cambiar el stock total.

---

## Parte 2: RMA

### PR 4: casos de RMA con el cliente

Se divide en tres partes:
- **4a**: casos en el panel, efectos en el inventario y comprobante de ingreso.
- **4b**: páginas de la tienda (instructivo, solicitud y consulta de estado).
- **4c** (hecho): reemplazo como pedido en $0 (`source: "rma"`), fuera de reportes.

- **Modelo `RmaCase`**:
  - número correlativo `RMA-0001` con `getNextSequence`;
  - datos del caso: cliente, pedido, `inventoryItemId`, serial, producto, falla informada, accesorios recibidos, fotos (Cloudinary), en garantía sí/no (calculado, con override);
  - `status`: `requested → open → received → diagnosing → (with_supplier) → resolved → closed`;
  - `resolution`: `repaired | replaced | refunded | credit_note | rejected | no_fault`;
  - notas internas y línea de tiempo.
- **Puede haber RMA sin serial**: para productos no serializados o vendidos antes de este sistema, alcanza con el producto y el pedido.
- **Nuevo estado de `InventoryItem`, `rma`**: la unidad que entra queda fuera del stock vendible y su `SerialEvent` apunta al caso.
- **Reemplazo**: se asigna otro serial disponible al cliente. Queda vinculado al caso y descuenta stock.
- **Devolución de dinero o nota de crédito**: se emite con lo que ya existe en `services/vouchers`.
- **Pantallas**:
  - `/admin/rma`: lista con pestañas por estado (mismo estilo que el resto del panel), antigüedad en días y alerta si un caso está estancado;
  - alta desde la ficha del serial o del pedido, con cliente y producto precargados.
- **Comprobante de ingreso en PDF** para el cliente, con número de RMA, falla y accesorios recibidos.

### PR 5: RMA con el proveedor (hecho)

- **Garantía del proveedor**: es un dato del proveedor, no del producto. El mismo producto puede tener distinta garantía según a quién se compró.
  - `Supplier.warrantyMonths`: plazo general de cada proveedor, editable desde una pantalla de proveedores (hoy no existe).
  - Override opcional en cada ítem de la compra, para cuando un proveedor da otro plazo en ciertas marcas o productos.
  - La garantía de cada serial corre desde la recepción de su compra, con el plazo del ítem si lo tiene, o si no el del proveedor.
- **Envío al proveedor**: el proveedor se toma de la compra del serial. Se registra la fecha y la guía o remito.
- **Resultados posibles**:
  - **reparado**: vuelve el mismo serial;
  - **reemplazado**: entra un `InventoryItem` nuevo vinculado al viejo, y el viejo queda `replaced`;
  - **nota de crédito**: se registra el monto;
  - **rechazado**.
- **Advertencia** si la garantía del proveedor ya venció cuando se envía.
- **Vista "en el proveedor"**: qué hay afuera, con quién y desde cuándo.

### PR 6: avisos y estadísticas (hecho)

- **Emails al cliente** (Resend) al cambiar de estado, y **aviso a Discord** cuando entra un caso.
- **Consulta pública del estado** por número de RMA más documento (opcional).
- **Estadísticas**: tasa de falla por producto, marca y proveedor, tiempo medio de resolución y costo de RMA.

---

## Decisiones

1. **Unicidad del serial**: único por producto (`productId + serialNormalized`). Si el mismo serial ya existe en otro producto, se avisa pero no se bloquea.
2. **Garantía al cliente**: 12 meses por defecto (configurable en `StoreSettings`), con override en el producto (algunos tienen 6).
3. **Reemplazo al cliente**: pedido en $0 marcado `source: "rma"`, vinculado al caso, sin factura nueva y excluido de los reportes de ventas y analytics.
4. **RMA desde la tienda**: entra en la primera versión (PR 4):
   - instructivo público ("Cómo pedir una garantía");
   - formulario de solicitud: número de pedido o serial, documento, falla y fotos. Crea un caso en estado `requested`, que el admin acepta o rechaza;
   - consulta del estado con número de RMA más documento.
5. **Ventas pendientes**: el serial se asigna al formalizar, como hoy. Se agrega como opcional al escanear: si el producto es serializado, se pide escanear el serial y queda precargado al formalizar (PR 3).
