-- Eventos de producto emitidos desde la base.
--
-- `time_entry_created` e `invoice_created` salían del browser (posthog-js) y,
-- para el MCP, del servidor de Next. Eso deja afuera cualquier canal que no
-- pase por ese código y pierde lo que corte un bloqueador. Las horas y los
-- invoices siempre terminan en estas dos tablas, entre por donde entre, así
-- que el evento se emite acá: un trigger por INSERT que le manda el evento a
-- PostHog con pg_net (asíncrono: no suma latencia al insert ni lo puede romper).
--
-- La project API key de PostHog (`phc_…`) es pública, pero no va versionada:
-- se carga una vez en `app_config`. Sin esa fila los triggers no hacen nada.
--
--   insert into public.app_config (key, value) values ('posthog_key', 'phc_…')
--   on conflict (key) do update set value = excluded.value;
--
-- Con el proyecto de PostHog fuera de US, cargar también 'posthog_host' (el
-- mismo valor que NEXT_PUBLIC_POSTHOG_HOST); sin esa fila se usa el host de US.
--
-- Aplicar ANTES de deployar el código que la acompaña: los inserts de la app
-- pasan a mandar `time_entries.source`, y sin la columna fallan.

create extension if not exists pg_net with schema extensions;

-- Desde dónde se cargó la entrada (tracker, quick_add, repeat, onboarding,
-- bulk_month, mcp). Solo para analítica; null en las entradas anteriores.
alter table public.time_entries add column if not exists source text;
alter table public.time_entries drop constraint if exists time_entries_source_format;
alter table public.time_entries
  add constraint time_entries_source_format check (source is null or source ~ '^[a-z_]{1,32}$');

-- Configuración que leen las funciones de la base. RLS sin policies: ni anon
-- ni authenticated la ven; solo la service role y las funciones security definer.
create table if not exists public.app_config (
  key text primary key,
  value text not null
);
alter table public.app_config enable row level security;
revoke all on public.app_config from anon, authenticated;

create or replace function public.emit_analytics_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key text;
  host text;
  event_name text;
  props jsonb;
begin
  select value into api_key from public.app_config where key = 'posthog_key';
  if api_key is null or api_key = '' then
    return new;
  end if;
  select value into host from public.app_config where key = 'posthog_host';

  if tg_table_name = 'time_entries' then
    event_name := 'time_entry_created';
    props := jsonb_build_object(
      'source', coalesce(new.source, 'unknown'),
      'duration_minutes', new.duration_minutes,
      'billable', new.billable
    );
  else
    -- Sin montos: cuánto factura cada usuario es dato suyo, no de la analítica.
    -- El invoice se inserta dentro de create_invoice() (20261203000014), en
    -- la misma transacción que marca sus horas: si eso falla, este request
    -- de pg_net se revierte con todo lo demás y el evento no sale.
    event_name := 'invoice_created';
    props := jsonb_build_object(
      'currency', new.currency,
      'total_minutes', new.total_minutes
    );
  end if;

  perform net.http_post(
    url := coalesce(nullif(host, ''), 'https://us.i.posthog.com') || '/i/v0/e/',
    body := jsonb_build_object(
      'api_key', api_key,
      'event', event_name,
      'distinct_id', new.user_id::text,
      'timestamp', to_char(new.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'properties', props || jsonb_build_object('$lib', 'registruti-db')
    ),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  -- La analítica nunca puede hacer fallar una carga de horas o un invoice.
  return new;
end;
$$;

revoke all on function public.emit_analytics_event() from public, anon, authenticated;

drop trigger if exists time_entries_emit_analytics on public.time_entries;
create trigger time_entries_emit_analytics
  after insert on public.time_entries
  for each row execute function public.emit_analytics_event();

drop trigger if exists invoices_emit_analytics on public.invoices;
create trigger invoices_emit_analytics
  after insert on public.invoices
  for each row execute function public.emit_analytics_event();
