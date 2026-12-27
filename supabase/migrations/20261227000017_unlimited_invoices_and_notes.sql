-- Invoices sin tope en el plan gratis, y notas en el invoice.
--
-- 1. El plan gratis ya no limita invoices: se va el trigger que los frenaba. El
--    tope de clientes activos (free_client_limit) no cambia.
-- 2. `create_invoice` acepta `p_notes`. La columna `invoices.notes` ya existía,
--    y el documento, el PDF y `get_public_invoice` ya la muestran; faltaba por
--    dónde cargarla.
--
-- `p_notes` tiene default: el front anterior, que llama sin notas, sigue
-- funcionando entre que se aplica esta migración y sale el deploy. Al revés no:
-- hay que aplicarla antes de deployar el código que la acompaña.

drop trigger if exists invoices_enforce_limit on public.invoices;
drop function if exists public.enforce_invoice_limit();
drop function if exists public.free_invoice_limit();

-- Mismo tope que MAX_INVOICE_NOTES en src/lib/types.ts.
alter table public.invoices drop constraint if exists invoices_notes_length;
alter table public.invoices
  add constraint invoices_notes_length check (char_length(notes) <= 1000);

-- Se borra la firma anterior: con las dos, una llamada sin notas sería ambigua.
drop function if exists public.create_invoice(uuid, date, date, date, uuid[], integer, numeric, text);

create or replace function public.create_invoice(
  p_client_id uuid,
  p_period_start date,
  p_period_end date,
  p_due_date date,
  p_entry_ids uuid[],
  p_expected_minutes integer,
  p_expected_rate numeric,
  p_expected_currency text,
  p_notes text default null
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
    hourly_rate, currency, total_minutes, total_amount, notes
  ) values (
    p_client_id, public.next_invoice_number(), p_period_start, p_period_end, p_due_date,
    v_client.hourly_rate, v_client.currency, v_minutes,
    round(v_minutes / 60.0 * v_client.hourly_rate, 2),
    nullif(btrim(p_notes, E' \t\r\n'), '')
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

revoke all on function public.create_invoice(uuid, date, date, date, uuid[], integer, numeric, text, text) from public, anon;
grant execute on function public.create_invoice(uuid, date, date, date, uuid[], integer, numeric, text, text) to authenticated;
