-- Aviso de primera hora (/api/cron/first-hour-email): un mail, una sola vez, a
-- quien creó un cliente hace tres horas y nunca cargó tiempo.
--
-- Lo dispara pg_cron y no el cron de Vercel, que en el plan Hobby corre una vez
-- por día. Cada 10 minutos la base mira si hay alguien, y solo en ese caso llama
-- a la app con pg_net.

alter table public.email_settings add column if not exists first_hour_sent_at timestamptz;

-- Con qué se identifica la base ante la app. Se genera acá y no sale de la
-- base: la ruta lo lee con la service role.
insert into public.app_config (key, value)
values ('email_cron_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- A quién le toca ahora. Cuenta desde el primer cliente y deja de insistir a las
-- 27 horas: así un corte no pierde el aviso, no les llega a cuentas viejas y todo
-- reintento cae dentro de las 24 h en que Resend descarta duplicados.
create or replace function public.first_hour_email_due()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from auth.users u
  join (
    select c.user_id, min(c.created_at) as created_at
    from public.clients c
    group by c.user_id
  ) first_client on first_client.user_id = u.id
  left join public.email_settings s on s.user_id = u.id
  where first_client.created_at <= now() - interval '3 hours'
    and first_client.created_at > now() - interval '27 hours'
    and u.email is not null
    and u.email_confirmed_at is not null
    and u.deleted_at is null
    and coalesce(s.enabled, true)
    and s.first_hour_sent_at is null
    and not exists (select 1 from public.time_entries t where t.user_id = u.id);
$$;

revoke all on function public.first_hour_email_due() from public, anon, authenticated;

-- Los mismos, con lo que necesita el mail. Crea la fila de quien no la tiene,
-- por el token de baja. Solo para la service role.
create or replace function public.first_hour_email_recipients()
returns table (user_id uuid, email text, unsubscribe_token uuid)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  insert into public.email_settings (user_id)
  select public.first_hour_email_due()
  on conflict (user_id) do nothing;

  return query
  select s.user_id, u.email::text, s.unsubscribe_token
  from public.first_hour_email_due() as due(user_id)
  join public.email_settings s on s.user_id = due.user_id
  join auth.users u on u.id = due.user_id
  order by s.created_at, s.user_id;
end;
$$;

revoke all on function public.first_hour_email_recipients() from public, anon, authenticated;
grant execute on function public.first_hour_email_recipients() to service_role;

create or replace function public.first_hour_email_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret text;
begin
  if not exists (select 1 from public.first_hour_email_due()) then
    return;
  end if;
  select value into secret from public.app_config where key = 'email_cron_secret';
  perform net.http_post(
    url := 'https://registruti.app/api/cron/first-hour-email',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || secret
    ),
    timeout_milliseconds := 60000
  );
end;
$$;

-- Solo la corre el cron (como postgres): nadie desde la API.
revoke all on function public.first_hour_email_tick() from public, anon, authenticated;

do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    if exists (select 1 from cron.job where jobname = 'first_hour_email') then
      perform cron.unschedule('first_hour_email');
    end if;
    perform cron.schedule('first_hour_email', '*/10 * * * *', $cron$select public.first_hour_email_tick()$cron$);
  else
    raise notice 'pg_cron no disponible: el aviso de primera hora no sale solo (corré first_hour_email_tick() a mano).';
  end if;
end
$do$;
