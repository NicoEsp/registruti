-- Crear invoices desde el servidor MCP.
--
-- El MCP entra con la service role: no tiene auth.uid() y saltea RLS, que es en
-- lo que se apoya `create_invoice` para saber de quién es cada fila. Esta
-- función recibe el usuario, verifica que el cliente y las entradas sean suyos
-- y llama a `create_invoice` con ese usuario como auth.uid(). Así la numeración,
-- los totales y las validaciones son los mismos que en la web.
--
-- `p_entries` son las entradas tal como el usuario las aprobó en el resumen:
-- [{id, entry_date, duration_minutes, description}]. Si alguna cambió, aunque el
-- total sea el mismo, no se crea nada.
--
-- Recibe un user_id arbitrario, así que solo la puede ejecutar la service role.
-- Es aditiva: no cambia nada de lo que ya existe.

create or replace function public.create_invoice_for_user(
  p_user_id uuid,
  p_client_id uuid,
  p_period_start date,
  p_period_end date,
  p_due_date date,
  p_entries jsonb,
  p_expected_rate numeric,
  p_expected_currency text,
  p_notes text default null
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_archived boolean;
  v_entry_ids uuid[];
  v_minutes integer;
  v_matching integer;
begin
  -- El lock evita que el cliente se archive o cambie de tarifa hasta el commit.
  select c.archived into v_archived
  from public.clients c
  where c.id = p_client_id and c.user_id = p_user_id
  for share;
  if not found then
    raise exception 'invoice_client_not_found: el cliente no existe';
  end if;
  if v_archived then
    raise exception 'invoice_client_archived: el cliente está archivado';
  end if;

  select array_agg(e.id), sum(e.duration_minutes)
    into v_entry_ids, v_minutes
  from jsonb_to_recordset(p_entries) as e(id uuid, duration_minutes integer);

  -- Primero el lock y después la comparación, en otra sentencia, para comparar
  -- contra lo último que se guardó.
  perform 1
  from public.time_entries t
  where t.id = any(v_entry_ids) and t.user_id = p_user_id
  order by t.id
  for update;

  select count(*) into v_matching
  from jsonb_to_recordset(p_entries)
    as e(id uuid, entry_date date, duration_minutes integer, description text)
  join public.time_entries t
    on t.id = e.id
   and t.user_id = p_user_id
   and t.entry_date = e.entry_date
   and t.duration_minutes = e.duration_minutes
   and t.description is not distinct from e.description;
  if v_matching <> coalesce(array_length(v_entry_ids, 1), 0) then
    raise exception 'invoice_entries_changed: las horas del período cambiaron';
  end if;

  -- Los dos settings que lee auth.uid(). `true`: valen solo en esta transacción,
  -- que en PostgREST es la de este llamado.
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id)::text, true);

  return public.create_invoice(
    p_client_id, p_period_start, p_period_end, p_due_date, v_entry_ids,
    v_minutes, p_expected_rate, p_expected_currency, p_notes
  );
end;
$$;

revoke all on function public.create_invoice_for_user(uuid, uuid, date, date, date, jsonb, numeric, text, text) from public, anon, authenticated;
grant execute on function public.create_invoice_for_user(uuid, uuid, date, date, date, jsonb, numeric, text, text) to service_role;
