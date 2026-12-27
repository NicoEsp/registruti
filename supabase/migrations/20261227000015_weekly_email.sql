-- Resumen semanal por mail (/api/cron/weekly-email).
--
-- Apagado para todas las cuentas: sin fila, o con enabled = false, no sale
-- ningún mail. Solo se prende desde Ajustes, y `enabled_at` guarda cuándo lo
-- pidió la persona.
--
-- Va en una tabla aparte y no en `profiles` porque el usuario puede escribir
-- cualquier columna de su perfil, y acá hay dos que son del servidor: el token
-- de baja y la última semana enviada.

create table if not exists public.weekly_email_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  enabled_at timestamptz,
  -- Va en el link de baja de cada mail: permite darse de baja sin sesión.
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  -- Lunes de la última semana enviada: evita mandar dos veces la misma.
  last_sent_week date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.weekly_email_settings enable row level security;

-- El usuario ve si lo tiene prendido, y nada más. Escribe solo por la RPC.
revoke all on public.weekly_email_settings from anon, authenticated;
grant select (user_id, enabled) on public.weekly_email_settings to authenticated;

drop policy if exists "weekly_email_settings_own_select" on public.weekly_email_settings;
create policy "weekly_email_settings_own_select" on public.weekly_email_settings
  for select
  to authenticated
  using (auth.uid() = user_id);

drop trigger if exists weekly_email_settings_set_updated_at on public.weekly_email_settings;
create trigger weekly_email_settings_set_updated_at
  before update on public.weekly_email_settings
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

  insert into public.weekly_email_settings as s (user_id, enabled, enabled_at)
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
create or replace function public.weekly_email_recipients()
returns table (
  user_id uuid,
  email text,
  country text,
  enabled_at timestamptz,
  unsubscribe_token uuid,
  last_sent_week date
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, u.email::text, p.country, s.enabled_at, s.unsubscribe_token, s.last_sent_week
  from public.weekly_email_settings s
  join auth.users u on u.id = s.user_id
  left join public.profiles p on p.user_id = s.user_id
  where s.enabled
    and u.email is not null
    and u.email_confirmed_at is not null
    and u.deleted_at is null
  order by s.enabled_at, s.user_id;
$$;

revoke all on function public.weekly_email_recipients() from public, anon, authenticated;
grant execute on function public.weekly_email_recipients() to service_role;
