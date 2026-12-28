-- Recordatorios de cobro por email (/api/cron/invoice-reminders), para el
-- lifetime access. Le llegan al cliente, en nombre de quien emitió el invoice:
-- 3 días antes del vencimiento, ese día y 7 días después.
--
-- Vienen apagados: se activan por invoice. Solo salen si el invoice está
-- enviado, tiene vencimiento y el cliente tiene email. Al marcarlo pagado se
-- cortan solos. El cliente puede darse de baja de los de esa persona.
--
-- Las tablas no se leen ni se escriben desde la API: el usuario pasa por
-- `get_invoice_reminders` y `set_invoice_reminders`, el cron por la service role.

create table if not exists public.invoice_reminders (
  invoice_id uuid primary key references public.invoices(id) on delete cascade,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- A quién le escribe cada usuario. Va aparte del invoice para que el link de
-- baja siga andando aunque se borre el invoice o cambie el email del cliente.
create table if not exists public.reminder_recipients (
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  opted_out_at timestamptz,
  primary key (user_id, email)
);

-- Una fila por recordatorio. Se crea antes de mandarlo, así dos corridas a la
-- vez no lo repiten. `sent_at` nulo: no hay confirmación de que haya salido, y no
-- se reintenta para no escribirle dos veces al cliente. Con `due_date` en la
-- clave, un vencimiento nuevo vuelve a empezar.
create table if not exists public.invoice_reminder_sends (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  stage text not null check (stage in ('before', 'due', 'overdue')),
  due_date date not null,
  email text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (invoice_id, due_date, stage)
);

alter table public.invoice_reminders enable row level security;
alter table public.reminder_recipients enable row level security;
alter table public.invoice_reminder_sends enable row level security;
revoke all on public.invoice_reminders, public.reminder_recipients, public.invoice_reminder_sends
  from public, anon, authenticated;
grant all on public.invoice_reminders, public.reminder_recipients, public.invoice_reminder_sends
  to service_role;

-- Qué toca hoy. Cada recordatorio tiene uno o dos días de margen por si una
-- corrida falla; pasado eso se saltea, para que no salgan dos seguidos. El cron
-- corre a las 14:00 UTC, cuando es el mismo día en todos los países de la app.
create or replace function public.invoice_reminders_due()
returns table (invoice_id uuid, stage text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.stage
  from (
    select i.id, i.user_id, i.due_date, lower(trim(c.email)) as email,
      case (now() at time zone 'utc')::date - i.due_date
        when -3 then 'before' when -2 then 'before'
        when 0 then 'due' when 1 then 'due'
        when 7 then 'overdue' when 8 then 'overdue' when 9 then 'overdue'
      end as stage
    from public.invoice_reminders r
    join public.invoices i on i.id = r.invoice_id
    join public.clients c on c.id = i.client_id and c.user_id = i.user_id
    join public.profiles p on p.user_id = i.user_id
    where r.enabled
      and i.status = 'sent'
      and trim(coalesce(p.business_name, '')) <> ''
  ) d
  where d.stage is not null
    and d.email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    and public.user_is_pro(d.user_id)
    and not exists (
      select 1 from public.reminder_recipients o
      where o.user_id = d.user_id and o.email = d.email and o.opted_out_at is not null
    )
    and not exists (
      select 1 from public.invoice_reminder_sends s
      where s.invoice_id = d.id and s.due_date = d.due_date and s.stage = d.stage
    )
  order by d.due_date, d.id;
$$;

revoke all on function public.invoice_reminders_due() from public, anon, authenticated;
grant execute on function public.invoice_reminders_due() to service_role;

-- Reserva un recordatorio y devuelve lo que necesita el mail. Vuelve a mirar si
-- corresponde: entre la lista y el envío pudieron marcarlo pagado. Sin filas,
-- no hay que mandar nada.
create or replace function public.claim_invoice_reminder(p_invoice_id uuid, p_stage text)
returns table (
  send_id uuid,
  email text,
  client_name text,
  business_name text,
  reply_to text,
  country text,
  invoice_number text,
  due_date date,
  total_amount numeric,
  currency text,
  share_token uuid,
  unsubscribe_token uuid
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_send public.invoice_reminder_sends;
begin
  insert into public.invoice_reminder_sends (invoice_id, stage, due_date, email)
  select i.id, d.stage, i.due_date, lower(trim(c.email))
  from public.invoice_reminders_due() d
  join public.invoices i on i.id = d.invoice_id
  join public.clients c on c.id = i.client_id
  where d.invoice_id = p_invoice_id and d.stage = p_stage
  on conflict do nothing
  returning * into v_send;
  if v_send.id is null then
    return;
  end if;

  insert into public.reminder_recipients (user_id, email)
  select i.user_id, v_send.email from public.invoices i where i.id = p_invoice_id
  on conflict do nothing;

  return query
  select v_send.id, v_send.email,
    coalesce(nullif(trim(c.contact_name), ''), c.name),
    trim(p.business_name),
    coalesce(nullif(trim(p.email), ''), u.email::text),
    p.country, i.invoice_number, i.due_date, i.total_amount, i.currency::text, i.share_token,
    o.unsubscribe_token
  from public.invoices i
  join public.clients c on c.id = i.client_id
  join public.profiles p on p.user_id = i.user_id
  join auth.users u on u.id = i.user_id
  join public.reminder_recipients o on o.user_id = i.user_id and o.email = v_send.email
  where i.id = p_invoice_id;
end;
$$;

revoke all on function public.claim_invoice_reminder(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_invoice_reminder(uuid, text) to service_role;

-- Lo que muestra la pantalla del invoice. Null si el invoice no es de quien pregunta.
create or replace function public.get_invoice_reminders(p_invoice_id uuid)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'enabled', coalesce(r.enabled, false),
    'reply_to', coalesce(nullif(trim(p.email), ''), u.email),
    'opted_out', exists (
      select 1 from public.reminder_recipients o
      where o.user_id = i.user_id and o.email = lower(trim(c.email)) and o.opted_out_at is not null
    ),
    'sends', coalesce(
      (
        select json_agg(
          json_build_object('stage', s.stage, 'email', s.email, 'sent_at', s.sent_at)
          order by s.created_at
        )
        from public.invoice_reminder_sends s
        where s.invoice_id = i.id and s.due_date = i.due_date
      ),
      '[]'::json
    )
  )
  from public.invoices i
  join public.clients c on c.id = i.client_id
  join auth.users u on u.id = i.user_id
  left join public.profiles p on p.user_id = i.user_id
  left join public.invoice_reminders r on r.invoice_id = i.id
  where i.id = p_invoice_id and i.user_id = auth.uid();
$$;

revoke all on function public.get_invoice_reminders(uuid) from public, anon;
grant execute on function public.get_invoice_reminders(uuid) to authenticated;

-- Activa o apaga los de un invoice. Activar pide lifetime access; apagar, no.
create or replace function public.set_invoice_reminders(p_invoice_id uuid, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.invoices i where i.id = p_invoice_id and i.user_id = auth.uid()
  ) then
    raise exception 'reminders_invoice_not_found: el invoice no existe' using errcode = 'P0001';
  end if;
  if p_enabled and not public.user_is_pro(auth.uid()) then
    raise exception 'reminders_not_pro: los recordatorios de cobro son del lifetime access'
      using errcode = 'P0001';
  end if;
  insert into public.invoice_reminders (invoice_id, enabled)
  values (p_invoice_id, p_enabled)
  on conflict (invoice_id) do update set enabled = excluded.enabled, updated_at = now();
end;
$$;

revoke all on function public.set_invoice_reminders(uuid, boolean) from public, anon;
grant execute on function public.set_invoice_reminders(uuid, boolean) to authenticated;
