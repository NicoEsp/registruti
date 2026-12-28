# Base de datos (Supabase)

El esquema de la app vive en `supabase/migrations/`. Hasta ahora las tablas se
crearon manualmente en el proyecto remoto y no estaban versionadas; a partir de
acá, todo cambio de base debería agregarse como una nueva migración.

## Cómo aplicar las migraciones

Estas migraciones son **aditivas** (no tocan datos ni columnas existentes).

**Opción A — SQL Editor (rápido):** abrí el proyecto en Supabase → *SQL Editor*
y pegá/ejecutá el contenido de cada archivo de `migrations/` en orden.

**Opción B — Supabase CLI (recomendado a futuro):**

```bash
supabase link --project-ref <TU_PROJECT_REF>
supabase db push
```

### Migraciones actuales

1. `20260702000001_profiles.sql` — tabla `profiles` (datos del emisor para las
   facturas) con RLS por usuario.
2. `20260702000002_invoice_numbering.sql` — contador atómico por usuario y la
   función `next_invoice_number()` para numeración correlativa sin colisiones.
   Siembra el contador con el máximo número ya existente por usuario.
3. `20260717000003_public_invoice_hardening.sql` — endurece el link público:
   fija el default versionado de `share_token` (columna `uuid`,
   `gen_random_uuid()`, ~122 bits, no adivinable), versiona la RPC
   `get_public_invoice` (security definer con `search_path` fijo) y agrega
   `regenerate_share_token()` para rotar un link filtrado. **Requerida** por el
   botón "Regenerar link" del detalle de factura.
4. `20260717000004_profile_country.sql` — columna `profiles.country` (país del
   emisor) que define etiqueta/formato del ID fiscal, moneda sugerida y locale
   de montos. **Requerida** por el selector de país de Ajustes/Onboarding.
5. `20260721000005_mcp_tokens.sql` — tabla `mcp_tokens` (tokens de acceso al
   servidor MCP, guardados como hash SHA-256) con RLS por usuario. **Requerida**
   por la sección "Conexión MCP" de Ajustes y por el endpoint `/api/mcp`.
6. `20260721000006_pricing_limits.sql` — planes y límites del free tier
   (freemium con lifetime access). Agrega `profiles.pro` / `profiles.pro_since`,
   los blinda para que el usuario no pueda auto-otorgárselos (trigger
   `protect_pro_columns`) y aplica los topes del plan gratis con triggers en
   `clients` (máx. **3** clientes activos) e `invoices` (máx. **4** facturas).
   Incluye la RPC `grant_pro(user_id, email)` (security definer, solo ejecutable
   por la service role) que usa el webhook de pago para activar el acceso.
   **Requerida** por el paywall de Clientes/Facturas y la sección "Plan" de
   Ajustes.
7. `20260903000007_mcp_oauth.sql` — OAuth 2.1 para el servidor MCP (Fase 2):
   tablas `oauth_clients` (clientes registrados dinámicamente), `oauth_grants`
   (autorizaciones que el usuario ve y revoca en Ajustes, con RLS de select y
   delete por dueño), `oauth_codes` (authorization codes de un solo uso) y
   `oauth_refresh_tokens` (rotativos), más las columnas `grant_id` y `scope` en
   `mcp_tokens` para los access tokens emitidos por OAuth. **Requerida** por
   todo el endpoint MCP, tokens personales incluidos: la verificación del
   bearer lee `grant_id` y `scope` de `mcp_tokens`, así que sin esta migración
   `/api/mcp` responde 500 para cualquier token.
8. `20260903000008_mcp_oauth_hardening.sql` — endurecimiento del OAuth:
   columna `oauth_clients.ip_hash` (hash de la IP que registró el cliente,
   para el rate limit del registro dinámico), índices para los predicados de
   limpieza y rate limit, la función `mcp_oauth_cleanup()` (borra codes y
   tokens vencidos, refresh tokens ya rotados y clientes registrados que
   nunca autorizaron) y, si `pg_cron` está disponible, el job horario
   `mcp_oauth_cleanup` que la ejecuta. **Requerida** por `/api/oauth/register`.
9. `20260903000009_oauth_register_atomic.sql` — la función
   `oauth_register_client()` (security definer, solo service role) que cuenta
   los registros por IP y globales y hace el insert en una sola transacción
   serializada con un advisory lock, y `mcp_oauth_cleanup()` corregida para
   conservar los refresh tokens rotados hasta que venzan (hacen falta para
   detectar un reuso tardío y revocar la autorización). **Requerida** por
   `/api/oauth/register`.
10. `20261023000010_payment_details.sql` — columna `profiles.payment_details`
    (cómo cobrar: alias/CBU, PayPal, Wise…, al pie del invoice) y
    `get_public_invoice` devolviendo además el perfil del emisor (`issuer`),
    para que el link público y su PDF salgan con "De:" y datos de pago.
    **Requerida** por el campo "Datos de pago" de Ajustes (sin ella, Ajustes
    guarda el resto y avisa); el link público tolera que falte.
11. `20261102000011_back_office.sql` — back office (`/admin`): `admin_emails()`
    e `is_admin()` (email confirmado del usuario logueado), tabla
    `lifetime_grants` (ventas de LemonSqueezy y accesos dados a mano, con
    policy de lectura solo para el admin), RPCs `admin_list_users`,
    `admin_grant_lifetime`, `admin_revoke_lifetime` y
    `admin_cancel_pending_grant` (security definer, verifican `is_admin()`),
    `refund_lifetime_sale` (solo service role, para `order_refunded`) y el
    trigger `on_auth_user_lifetime` que activa los accesos pendientes cuando
    una cuenta confirma ese email (serializado por email con
    `lock_lifetime_email`, igual que el alta manual y la venta, para que una
    cuenta que se crea en el mismo momento no deje el acceso pendiente). Redefine `protect_pro_columns` para que el
    admin pueda escribir `pro`. Pasa los pro existentes (salvo el owner) a
    `lifetime_grants` como accesos manuales. **Requerida** por `/admin` y por
    el webhook de LemonSqueezy.
12. `20261103000012_lifetime_sale_atomic.sql` — `record_lifetime_sale()` (da el
    acceso y registra la venta en una sola transacción; no hace nada si la
    orden ya se procesó) y `refund_lifetime_sale(order_id, email)`, que si el
    reembolso llega antes que la venta deja la orden registrada como
    reembolsada (también si el admin ya lo había revocado). Las dos solo para
    la service role, serializadas por orden y por usuario
    (`lock_lifetime_user`), para que reembolsos o compras simultáneas del mismo
    usuario no dejen mal su `pro`.
    **Requerida** por el webhook de LemonSqueezy.
13. `20261202000013_analytics_events.sql` — eventos de producto desde la base:
    columna `time_entries.source` (desde dónde se cargó la entrada), tabla
    `app_config` (RLS sin policies) y el trigger `emit_analytics_event` en
    `time_entries` e `invoices`, que manda `time_entry_created` e
    `invoice_created` a PostHog con `pg_net`. Así cuentan igual la web, el MCP
    y cualquier canal futuro. **Requerida** antes de deployar el código que la
    acompaña: los inserts de la app mandan `source` y sin la columna fallan.
    Después de aplicarla hay que cargar la project API key de PostHog (la misma
    `NEXT_PUBLIC_POSTHOG_KEY`); sin esa fila los triggers no emiten nada:
    `insert into public.app_config (key, value) values ('posthog_key', 'phc_…');`
    Si el proyecto de PostHog no está en US (`NEXT_PUBLIC_POSTHOG_HOST`
    definido), cargar también `posthog_host` con ese mismo host; sin esa fila
    el trigger usa `https://us.i.posthog.com`.
14. `20261203000014_create_invoice_atomic.sql` — RPC `create_invoice()`: valida
    la tarifa y la moneda (y que sean las que el usuario vio en el resumen), verifica que las
    horas sigan siendo las de ese resumen, inserta el
    invoice con sus totales y marca las entradas, todo en una transacción. Si
    algo no cierra no queda nada a medias ni se emite `invoice_created`. Suma
    el check `invoices_total_amount_positive`: no se emite un invoice en $0.
    **Requerida** por "Nuevo invoice", que ya no inserta directo en `invoices`.
15. `20261227000015_weekly_email.sql` — resumen semanal por mail: tabla
    `email_settings` (si la cuenta recibe mails, el token de baja y lo ya
    enviado), `set_weekly_email()` (el usuario lo prende o apaga desde Ajustes)
    y `weekly_email_recipients()` (a quién mandarle; solo service role). Viene
    activo: una cuenta sin fila cuenta como activada.
    **Requerida** por la sección "Resumen semanal" de Ajustes y por
    `/api/cron/weekly-email`.
16. `20261227000016_first_hour_email.sql` — aviso de primera hora: un mail, una
    sola vez, a quien creó su primer cliente hace 3 horas y nunca cargó tiempo.
    Programa con `pg_cron` el job `first_hour_email`, que cada 10 minutos llama
    con `pg_net` a `/api/cron/first-hour-email` solo si hay a quién mandarle, y
    genera el secreto de esa llamada en `app_config` (`email_cron_secret`).
    Para frenarlo: `select cron.unschedule('first_hour_email');`
17. `20261227000017_unlimited_invoices_and_notes.sql` — saca el tope de invoices
    del plan gratis (el trigger de la 6; el de clientes sigue) y suma `p_notes`
    a `create_invoice()`, con un máximo de 1000 caracteres. **Requerida** antes
    de deployar el código que la acompaña: "Nuevo invoice" manda `p_notes`.
18. `20261228000018_invoice_branding.sql` — logo propio e invoices sin la marca
    Registruti, para el lifetime access: `profiles.logo` (data URI PNG o JPEG,
    con formato y tamaño validados) y `get_public_invoice()` devuelve
    `unbranded` e `issuer.logo` según el plan de quien emitió. **Requerida**
    antes de deployar el código que la acompaña.
19. `20261228000019_mcp_create_invoice.sql` — crear invoices desde el MCP:
    `create_invoice_for_user`, que recibe el usuario, verifica que el cliente y
    las horas sean suyos y llama a `create_invoice`. Solo la ejecuta la service
    role. Aplicarla antes del deploy: sin ella, la tool `create_invoice` falla.
20. `20261228000020_invoice_reminders.sql` — recordatorios de cobro por email,
    para el lifetime access: qué invoices los tienen activos, qué se mandó y qué
    clientes se dieron de baja. **Requerida** antes de deployar el código que la
    acompaña: la pantalla del invoice y el cron la usan.

### Activar el lifetime access de un usuario

El flag `pro` solo se puede setear desde la **service role** (webhook de pago),
el **back office** (`/admin`, solo el admin) o el **SQL Editor** — el usuario no
puede escribirlo. Lo normal es que lo haga el webhook de LemonSqueezy; a mano,
desde `/admin` → *Dar lifetime access* (queda registrado con nota). Desde el SQL
Editor también funciona, pero no aparece en Ventas y accesos:

```sql
select public.grant_pro(null, 'cliente@mail.com');
```

`grant_pro` resuelve el usuario por `user_id` (preferido, lo manda el checkout en
`custom_data`) o por email, e inserta/actualiza el perfil de forma idempotente.

**Owner siempre pro:** los emails de `owner_emails()` son pro de forma
incondicional — `user_is_pro` los reconoce por email leyendo `auth.users`, así
que la garantía sobrevive incluso a un reset de su fila en `profiles`. Para
sumar/quitar owners, editá esa función. La UI lo consulta vía la RPC
`is_pro_self()` (misma lógica que el enforcement), así que nunca ve el paywall.

## Servidor MCP (`/api/mcp`)

El endpoint MCP corre con la **service role key** (bypassa RLS), así que necesita
env vars propias en Vercel además de las publicables:

```env
SUPABASE_URL=...                 # URL del proyecto (misma que NEXT_PUBLIC_SUPABASE_URL)
SUPABASE_SERVICE_ROLE_KEY=...    # Settings → API → service_role (secreta)
```

Ninguna tiene fallback: si falta alguna, el endpoint responde 500 en vez de
adivinar. La URL se pide explícita a propósito — aparear la service role key con
la URL equivocada leería/escribiría en el proyecto que no es. Toda query del
servidor MCP filtra además por `user_id` (resuelto a partir del hash del token),
porque la service role no aplica RLS por sí sola.

El flujo OAuth (`/api/oauth/*`, `/oauth/authorize`) usa el mismo cliente admin
para las tablas `oauth_*` (que no tienen policies para el usuario, salvo
select/delete de `oauth_grants`) y para verificar el JWT del usuario al aprobar
(`auth.getUser(jwt)`). Los secretos (codes, tokens, client secrets) se guardan
solo como SHA-256.

## Auditar RLS

Row Level Security debe estar **activo** en todas las tablas con datos de
usuario. Verificalo corriendo esto en el SQL Editor:

```sql
select
  t.tablename,
  t.rowsecurity as rls_activo,
  count(p.policyname) as cant_policies
from pg_tables t
left join pg_policies p
  on p.schemaname = t.schemaname and p.tablename = t.tablename
where t.schemaname = 'public'
group by t.tablename, t.rowsecurity
order by t.tablename;
```

Toda tabla con datos de usuario (`clients`, `time_entries`, `invoices`,
`profiles`, `invoice_counters`, `mcp_tokens`, `oauth_grants`, `lifetime_grants`,
`email_settings`) debe mostrar `rls_activo = true` y
al menos una policy. Las tablas `oauth_clients`, `oauth_codes`, `oauth_refresh_tokens` y `app_config`
tienen RLS activo y **cero** policies a propósito: solo las opera la service role.

Toda tabla con datos de usuario debe mostrar `rls_activo = true` y
al menos una policy. Si alguna aparece en `false`, hay una fuga de datos entre usuarios y hay
que activar RLS y agregar policies antes de salir a producción.
