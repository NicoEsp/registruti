-- Creación atómica del invoice, y nunca en $0.
--
-- Hasta acá el browser insertaba el invoice y después marcaba las horas en
-- tandas; si el marcado fallaba, lo deshacía con más requests. Dos problemas:
--
-- 1. `invoice_created` sale del trigger de INSERT en `invoices`
--    (20261202000013), así que un invoice deshecho quedaba contado igual.
-- 2. Un cliente creado al vuelo arranca con tarifa 0, y nada impedía emitirle
--    un invoice por $0.
--
-- `create_invoice` hace todo en una transacción: valida la tarifa, bloquea las
-- entradas, verifica que sigan siendo las del resumen que vio el usuario,
-- inserta el invoice ya con sus totales y marca las horas. Si algo no cierra,
-- lanza y no queda nada: ni invoice, ni horas marcadas, ni evento (pg_net
-- encola el request en la misma transacción).
--
-- Security invoker a propósito: corre con el RLS del usuario y con el trigger
-- del límite del plan gratis, igual que el insert directo de antes.

-- Firmas anteriores (sin tarifa ni moneda esperadas), por si esta migración
-- ya se aplicó en una versión previa.
drop function if exists public.create_invoice(uuid, date, date, date, uuid[], integer);
drop function if exists public.create_invoice(uuid, date, date, date, uuid[], integer, numeric);

create or replace function public.create_invoice(
  p_client_id uuid,
  p_period_start date,
  p_period_end date,
  p_due_date date,
  p_entry_ids uuid[],
  p_expected_minutes integer,
  p_expected_rate numeric,
  p_expected_currency text
)
returns public.invoices
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_client public.clients;
  v_invoice public.invoices;
  v_count integer;
  v_minutes integer;
begin
  select * into v_client from public.clients where id = p_client_id;
  if not found then
    raise exception 'invoice_client_not_found: el cliente no existe';
  end if;
  if v_client.hourly_rate <= 0 then
    raise exception 'invoice_zero_rate: el cliente no tiene tarifa por hora';
  end if;
  -- El invoice se emite con la tarifa y la moneda que el usuario vio en el
  -- resumen. Si cambiaron en el medio (otra pestaña), se corta para que las
  -- vuelva a ver.
  if p_expected_rate is null
     or v_client.hourly_rate <> p_expected_rate
     or v_client.currency is distinct from p_expected_currency then
    raise exception 'invoice_rate_changed: la tarifa o la moneda del cliente cambió';
  end if;
  if coalesce(array_length(p_entry_ids, 1), 0) = 0 then
    raise exception 'invoice_no_entries: no hay horas para facturar';
  end if;

  -- Bloquea las entradas y mide lo que realmente se va a facturar. Las que ya
  -- no cumplen (borradas, editadas, facturadas desde otra pestaña o el MCP)
  -- quedan afuera y hacen saltar la comparación de abajo.
  select count(*), coalesce(sum(s.duration_minutes), 0)
    into v_count, v_minutes
  from (
    select t.duration_minutes
    from public.time_entries t
    where t.id = any(p_entry_ids)
      and t.client_id = p_client_id
      and t.billable
      and t.invoice_id is null
      and t.entry_date between p_period_start and p_period_end
    for update
  ) s;

  if v_count <> array_length(p_entry_ids, 1) or v_minutes <> p_expected_minutes then
    raise exception 'invoice_entries_changed: las horas del período cambiaron';
  end if;

  insert into public.invoices (
    client_id, invoice_number, period_start, period_end, due_date,
    hourly_rate, currency, total_minutes, total_amount
  ) values (
    p_client_id, public.next_invoice_number(), p_period_start, p_period_end, p_due_date,
    v_client.hourly_rate, v_client.currency, v_minutes,
    round(v_minutes / 60.0 * v_client.hourly_rate, 2)
  )
  returning * into v_invoice;

  update public.time_entries t
    set invoice_id = v_invoice.id
  where t.id = any(p_entry_ids)
    and t.client_id = p_client_id
    and t.billable
    and t.invoice_id is null
    and t.entry_date between p_period_start and p_period_end;

  return v_invoice;
end;
$$;

revoke all on function public.create_invoice(uuid, date, date, date, uuid[], integer, numeric, text) from public, anon;
grant execute on function public.create_invoice(uuid, date, date, date, uuid[], integer, numeric, text) to authenticated;

-- Red de seguridad para cualquier insert que no pase por la función. Se agrega
-- NOT VALID para que un invoice histórico en $0 no haga fallar la migración
-- (y deje sin instalar la función de arriba); se valida si no hay ninguno.
alter table public.invoices drop constraint if exists invoices_total_amount_positive;
alter table public.invoices
  add constraint invoices_total_amount_positive check (total_amount > 0) not valid;

do $$
begin
  if not exists (select 1 from public.invoices where total_amount <= 0) then
    alter table public.invoices validate constraint invoices_total_amount_positive;
  else
    raise notice 'Hay invoices con total <= 0: corregilos y corré VALIDATE CONSTRAINT invoices_total_amount_positive';
  end if;
end;
$$;
