import { supabase } from "@/lib/supabase";
import { setMoneyLocale } from "@/lib/format";
import { localeFor } from "@/lib/countries";
import type { Profile } from "@/lib/types";
import { fetchIsPro } from "@/lib/plan";
import { issuerFromProfile, type InvoiceIssuer } from "@/lib/invoiceIssuer";

/**
 * Perfil del usuario (datos del emisor + país). Devuelve null si no hay perfil
 * cargado o si la tabla `profiles` todavía no fue creada (migración sin
 * aplicar), para no romper a quien la usa. Se selecciona `*` para tolerar
 * columnas que aún no existan en la base remota (ej. `country`).
 */
export async function fetchProfile(): Promise<Partial<Profile> | null> {
  const { data, error } = await supabase.from("profiles").select("*").maybeSingle();
  if (error || !data) return null;
  return data as Partial<Profile>;
}

/** País del perfil, sin traer el resto: el logo pesa y esto corre en cada carga. */
export async function fetchProfileCountry(): Promise<string | null> {
  const { data, error } = await supabase.from("profiles").select("country").maybeSingle();
  if (error || !data) return null;
  return data.country ?? null;
}

/** Datos del emisor (perfil y plan del usuario) para incluir en los invoices. */
export async function fetchIssuer(): Promise<InvoiceIssuer | null> {
  const [profile, pro] = await Promise.all([fetchProfile(), fetchIsPro()]);
  return issuerFromProfile(profile, pro);
}

/** Ajusta el locale de formateo de montos al país del perfil. */
export async function applyProfileMoneyLocale(): Promise<void> {
  setMoneyLocale(localeFor(await fetchProfileCountry()));
}
