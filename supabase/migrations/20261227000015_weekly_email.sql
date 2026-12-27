-- Resumen semanal por mail (/api/cron/weekly-email).
--
-- Activo para todas las cuentas: sin fila en `email_settings` cuenta como
-- activado. Se apaga desde Ajustes o con el link de baja, que además cortan el
-- aviso de primera hora (20261227000016).
--
-- Va en una tabla aparte y no en `profiles` porque el usuario puede escribir
-- cualquier columna de su perfil, y acá hay columnas que son del servidor: el
-- token de baja y lo que ya se envió.

create table if not exists public.email_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default true,
  -- Cuándo lo volvió a prender desde Ajustes. Null si nunca lo tocó.
  enabled_at timestamptz,
  -- Va en el link de baja de cada mail: permite darse de baja sin sesión.
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  -- Lunes de la última semana enviada: evita mandar dos veces la misma.
  last_sent_week date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.email_settings enable row level security;

-- El usuario ve si lo tiene prendido, y nada más. Escribe solo por la RPC.
revoke all on public.email_settings from anon, authenticated;
grant select (user_id, enabled) on public.email_settings to authenticated;

drop policy if exists "email_settings_own_select" on public.email_settings;
create policy "email_settings_own_select" on public.email_settings
  for select
  to authenticated
  using (auth.uid() = user_id);

drop trigger if exists email_settings_set_updated_at on public.email_settings;
create trigger email_settings_set_updated_at
  before update on public.email_settings
  for each row execute function public.set_updated_at();

-- Prende o apaga el resumen del usuario logueado. Devuelve cómo quedó.
create or replace function public.set_weekly_email(p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'No hay sesión activa.' using errcode = '42501';
  end if;
  if p_enabled is null then
    raise exception 'Falta indicar si se activa o no.' using errcode = '22004';
  end if;

  insert into public.email_settings as s (user_id, enabled, enabled_at)
  values (uid, p_enabled, case when p_enabled then now() end)
  on conflict (user_id) do update
    set enabled = excluded.enabled,
        -- Volver a guardar lo mismo no cambia la fecha del pedido.
        enabled_at = case
          when excluded.enabled and not s.enabled then now()
          else s.enabled_at
        end;
  return p_enabled;
end;
$$;

revoke all on function public.set_weekly_email(boolean) from public, anon;
grant execute on function public.set_weekly_email(boolean) to authenticated;

-- A quién mandarle, con el email de la cuenta (no el del perfil, que es el que
-- ven sus clientes). Solo para la service role.
--
-- Se pausa para quien dejó de usar la app: cuatro semanas sin cargar nada y sin
-- haberlo prendido a mano en ese plazo. Cuenta cuándo cargó (`created_at`), no la
-- fecha trabajada: ponerse al día con horas viejas también es usarla.
-- Crea la fila de quien todavía no la tiene, porque el mail lleva su token.
create or replace function public.weekly_email_recipients()
returns table (
  user_id uuid,
  email text,
  country text,
  enabled_at timestamptz,
  unsubscribe_token uuid,
  last_sent_week date
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  insert into public.email_settings (user_id)
  select distinct t.user_id
  from public.time_entries t
  join auth.users u on u.id = t.user_id
  where t.created_at > now() - interval '28 days'
  on conflict (user_id) do nothing;

  return query
  select s.user_id, u.email::text, p.country, s.enabled_at, s.unsubscribe_token, s.last_sent_week
  from public.email_settings s
  join auth.users u on u.id = s.user_id
  left join public.profiles p on p.user_id = s.user_id
  where s.enabled
    and u.email is not null
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and (
      s.enabled_at > now() - interval '28 days'
      or exists (
        select 1 from public.time_entries t
        where t.user_id = s.user_id and t.created_at > now() - interval '28 days'
      )
    )
  order by s.created_at, s.user_id;
end;
$$;

revoke all on function public.weekly_email_recipients() from public, anon, authenticated;
grant execute on function public.weekly_email_recipients() to service_role;
