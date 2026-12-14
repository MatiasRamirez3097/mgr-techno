# Revisión de datos de productos desde una PC

Una tarea programada corre Claude Code en modo no interactivo (`claude -p`, con la suscripción de la PC, sin la API paga). Claude investiga en la web el **peso y las medidas de la caja** (los usa la cotización de Andreani), el **GTIN**, el **MPN** y la **marca** de cada producto, y sube lo que encontró al sitio:

1. `cli.ts next 10` le pide al sitio los próximos productos (`GET /api/cron/product-data-review`): los que todavía no se revisaron, primero los publicados y, entre ellos, los que no tienen peso o medidas. Los que ya tienen datos también entran, porque pueden estar mal. Los combos no entran.
2. Claude los investiga siguiendo los criterios de `PROMPT.md` (gabinetes: caja, o gabinete + 4 cm por lado; chicos: caja + 2 cm, etc.).
3. `cli.ts submit work/batch.json` sube el resultado (`POST` a la misma ruta). El sitio guarda sólo lo que cambia y marca el producto como revisado.
4. En el panel, **Productos → Revisión de datos**, se elige campo por campo si se usa el valor nuevo o se conserva el anterior. En **Configuración → Revisión de datos de productos** se puede apagar la aprobación: los cambios se aplican solos, salvo los de confianza baja.

"Revisar de nuevo" (en una revisión ya resuelta) vuelve a poner el producto en la cola.

Claude sólo puede usar la búsqueda web, `cli.ts` y la carpeta `work/` (ver `run.cmd`). El token lo lee `cli.ts` de `.env.local`; Claude no lo ve.

## Requisitos de la PC

- Node.js y el repo clonado, con `npm install` hecho.
- Claude Code instalado (`claude --version`).
- **Token de larga duración de Claude:** la sesión normal de `claude` vence y la tarea quedaría fallando sin avisar. En una terminal:
  ```powershell
  claude setup-token
  ```
  Después guardá el token que muestra como variable de entorno de tu usuario (cerrá y volvé a abrir la terminal después):
  ```powershell
  setx CLAUDE_CODE_OAUTH_TOKEN "<el token>"
  ```
- En `.env.local`, en la raíz del repo:
  - `PRODUCT_DATA_REVIEW_TOKEN`: el mismo valor que en Vercel.
  - `PRODUCT_DATA_REVIEW_URL` (opcional): por defecto, `https://mgrtechno.com.ar/api/cron/product-data-review`.

## Configuración en Vercel

1. **Variable de entorno `PRODUCT_DATA_REVIEW_TOKEN`**: un valor largo y aleatorio, y después un redeploy. Para generarlo en PowerShell:
   ```powershell
   [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
   ```
2. **Firewall**: si la regla de Bypass es *starts with* `/api/cron/` (la de AIR y referencias de precio), ya cubre esta ruta. Si no, agregá `/api/cron/product-data-review`.

## Probar a mano

```powershell
npx --no-install tsx tools/product-data-review/cli.ts next 3
tools\product-data-review\run.cmd
```

Lo que hace Claude queda en `product-data-review.log`.

## Tarea programada

Al principio conviene correrla seguido para revisar todo el catálogo (10 productos por corrida, cada 2 horas):

```powershell
schtasks /Create /SC HOURLY /MO 2 /TN "MGR Techno - Revision de datos" /TR "C:\Proyectos\mgr-techno\tools\product-data-review\run.cmd" /F
```

Cuando el panel muestre que no quedan productos sin revisar, pasala a una vez por día (para los productos nuevos):

```powershell
schtasks /Create /SC DAILY /ST 03:00 /TN "MGR Techno - Revision de datos" /TR "C:\Proyectos\mgr-techno\tools\product-data-review\run.cmd" /F
```

- La cantidad por corrida (10) está en el paso 1 de `PROMPT.md`; los criterios de medidas, en la misma página.
- El modelo (`--model sonnet`) está en `run.cmd`: gasta menos del límite de la suscripción que Opus.
- Para borrarla: `schtasks /Delete /TN "MGR Techno - Revision de datos" /F`.
