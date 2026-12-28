-- Crear invoices desde el servidor MCP.
--
-- El MCP entra con la service role: no tiene auth.uid() y saltea RLS, que es en
-- lo que se apoya `create_invoice` para saber de quién es cada fila. Esta
-- función recibe el usuario, verifica que el cliente y las entradas sean suyos
-- y llama a `create_invoice` con ese usuario como auth.uid(). Así la numeración,
-- los totales y las validaciones son los mismos que en la web.
--
-- Recibe un user_id arbitrario, así que solo la puede ejecutar la service role.
-- Es aditiva: no cambia nada de lo que ya existe.

create or replace function public.create_invoice_for_user(
  p_user_id uuid,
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
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or not exists (
    select 1 from public.clients c where c.id = p_client_id and c.user_id = p_user_id
  ) then
    raise exception 'invoice_client_not_found: el cliente no existe';
  end if;
  if exists (
    select 1 from public.time_entries t
    where t.id = any(p_entry_ids) and t.user_id <> p_user_id
  ) then
    raise exception 'invoice_entries_changed: las horas del período cambiaron';
  end if;

  -- Los dos settings que lee auth.uid(). `true`: valen solo en esta transacción,
  -- que en PostgREST es la de este llamado.
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id)::text, true);

  return public.create_invoice(
    p_client_id, p_period_start, p_period_end, p_due_date, p_entry_ids,
    p_expected_minutes, p_expected_rate, p_expected_currency, p_notes
  );
end;
$$;

revoke all on function public.create_invoice_for_user(uuid, uuid, date, date, date, uuid[], integer, numeric, text, text) from public, anon, authenticated;
grant execute on function public.create_invoice_for_user(uuid, uuid, date, date, date, uuid[], integer, numeric, text, text) to service_role;
