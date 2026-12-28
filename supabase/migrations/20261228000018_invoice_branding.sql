-- Logo propio e invoices sin la marca Registruti, para el lifetime access.
--
-- 1. `profiles.logo`: el logo del emisor como data URI (PNG o JPEG, ya achicado
--    por el browser). Va en la fila y no en un bucket: el PDF lo necesita
--    embebido, y así el link público no pide nada a otra URL. El formato se
--    valida acá para que no entre una URL externa ni un SVG.
-- 2. `get_public_invoice` devuelve `issuer.logo` y `unbranded`, según el plan de
--    quien emitió el invoice. Quien lo abre no tiene sesión, así que el plan lo
--    decide la base. Si se quita el lifetime access, el logo queda guardado pero
--    deja de salir y vuelve el pie "Hecho con Registruti".
--
-- Solo agrega: el front anterior ignora las claves nuevas. Aplicarla antes de
-- deployar el código que la acompaña.

alter table public.profiles
  add column if not exists logo text;

comment on column public.profiles.logo is
  'Logo del emisor para los invoices (data URI PNG o JPEG). Solo se muestra con lifetime access.';

-- Mismo tope que MAX_LOGO_CHARS en src/lib/logo.ts.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_logo_format' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_logo_format check (
        char_length(logo) <= 200000
        and logo ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+=*$'
      );
  end if;
end $$;

-- Misma firma que en 20261023000010: `create or replace` conserva owner y permisos.
create or replace function public.get_public_invoice(p_token text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'invoice', json_build_object(
      'id', i.id,
      'client_id', i.client_id,
      'invoice_number', i.invoice_number,
      'period_start', i.period_start,
      'period_end', i.period_end,
      'issue_date', i.issue_date,
      'due_date', i.due_date,
      'status', i.status,
      'hourly_rate', i.hourly_rate,
      'currency', i.currency,
      'total_minutes', i.total_minutes,
      'total_amount', i.total_amount,
      'notes', i.notes,
      'share_token', i.share_token,
      'created_at', i.created_at
    ),
    'client', json_build_object(
      'name', c.name,
      'email', c.email,
      'contact_name', c.contact_name
    ),
    -- Null si el usuario nunca cargó su perfil: la página lo tolera.
    'issuer', (
      select json_build_object(
        'business_name', p.business_name,
        'tax_id', p.tax_id,
        'email', p.email,
        'address', p.address,
        'payment_details', p.payment_details,
        'logo', case when public.user_is_pro(i.user_id) then p.logo end
      )
      from public.profiles p
      where p.user_id = i.user_id
    ),
    'unbranded', public.user_is_pro(i.user_id),
    'entries', coalesce(
      (
        select json_agg(
          json_build_object(
            'entry_date', e.entry_date,
            'duration_minutes', e.duration_minutes,
            'description', e.description
          )
          order by e.entry_date
        )
        from public.time_entries e
        where e.invoice_id = i.id
      ),
      '[]'::json
    )
  )
  from public.invoices i
  join public.clients c on c.id = i.client_id
  where i.share_token = (
    case
      when p_token ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then p_token::uuid
      else null
    end
  );
$$;

revoke execute on function public.get_public_invoice(text) from public;
grant execute on function public.get_public_invoice(text) to anon, authenticated;
