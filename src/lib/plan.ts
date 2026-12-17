import { supabase } from "@/lib/supabase";

// Límites del plan gratis. Deben coincidir con free_client_limit() /
// free_invoice_limit() de la migración 20260721000006_pricing_limits.sql
// (la base es la fuente de verdad; esto es solo para la UX).
export const FREE_CLIENT_LIMIT = 3;
export const FREE_INVOICE_LIMIT = 4;

// URL base del checkout del lifetime access en LemonSqueezy (el "buy link" del
// producto). Es pública, así que va hardcodeada como default; se puede
// sobreescribir por env var. Si quedara vacía, el paywall cae a un mailto.
const DEFAULT_CHECKOUT_URL =
  "https://nicoproducto.lemonsqueezy.com/checkout/buy/e1727dda-4b32-4d09-a210-95d1e210dbd7";
export const CHECKOUT_URL =
  process.env.NEXT_PUBLIC_LEMONSQUEEZY_CHECKOUT_URL ?? DEFAULT_CHECKOUT_URL;
export const CHECKOUT_CONTACT_EMAIL = "hola@registruti.app";

// Precio del lifetime access en ARS. Fuente única para toda la UI.
export const LIFETIME_PRICE_ARS = 100_000;

// ARS 100.000 / ~1.645 (oficial venta 16-dic-2026). Actualizar a mano.
export const LIFETIME_PRICE_USD_APPROX = 60;

// Precio en USD para internacionalización futura (opcional). No es el
// aproximado que muestra el toggle: el cobro sigue siendo en pesos.
export const LIFETIME_PRICE_USD: number | null = null;

export type PriceCurrency = "ARS" | "USD";

export const LIFETIME_PRICE_CHARGE_NOTE =
  "Se cobra en pesos argentinos; tu banco lo convierte a tu moneda.";

/** Texto del monto. ARS es lo que renderiza el server; USD es aproximado. */
export function lifetimeAmount(currency: PriceCurrency): string {
  if (currency === "USD") return `aprox. USD ${LIFETIME_PRICE_USD_APPROX}`;
  return `ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")}`;
}

export interface PlanStatus {
  pro: boolean;
  /**
   * false si `is_pro_self` falló. En ese caso `pro` es false, pero no es un
   * plan gratis confirmado: no hay que ofrecer la compra automática.
   */
  entitlementKnown: boolean;
  /** null si la consulta de conteo falló. 0 es un cero real. */
  activeClients: number | null;
  invoices: number | null;
}

/**
 * Resultado de `is_pro_self`. `null` es un error de la RPC, distinto de
 * `false` (plan gratis confirmado).
 */
async function readProEntitlement(): Promise<boolean | null> {
  const { data, error } = await supabase.rpc("is_pro_self");
  if (error) return null;
  return data === true;
}

/**
 * ¿El usuario logueado tiene lifetime access? Fuente de verdad: la RPC
 * `is_pro_self`, que usa la MISMA lógica que el enforcement (incluye el check de
 * owner por email). Si la RPC falla, devuelve false para no romper la UI de
 * límites; el detalle de si el resultado es confiable está en `fetchPlanStatus`.
 */
export async function fetchIsPro(): Promise<boolean> {
  return (await readProEntitlement()) === true;
}

/**
 * Estado del plan del usuario: si tiene lifetime access y cuánto lleva usado.
 */
export async function fetchPlanStatus(): Promise<PlanStatus> {
  const [entitlement, clientsRes, invoicesRes] = await Promise.all([
    readProEntitlement(),
    supabase
      .from("clients")
      .select("id", { count: "exact", head: true })
      .eq("archived", false),
    supabase.from("invoices").select("id", { count: "exact", head: true }),
  ]);
  return {
    pro: entitlement === true,
    entitlementKnown: entitlement !== null,
    activeClients: countResult(clientsRes),
    invoices: countResult(invoicesRes),
  };
}

function countResult(res: { count: number | null; error: { message: string } | null }): number | null {
  if (res.error || res.count === null) return null;
  return res.count;
}

export function clientsAtLimit(status: PlanStatus): boolean {
  return !status.pro && status.activeClients !== null && status.activeClients >= FREE_CLIENT_LIMIT;
}

export function invoicesAtLimit(status: PlanStatus): boolean {
  return !status.pro && status.invoices !== null && status.invoices >= FREE_INVOICE_LIMIT;
}

/**
 * Arma el link de checkout de LemonSqueezy con el `user_id` y el email
 * precargados. Mandar el user_id en custom_data es lo que le permite al webhook
 * activar al usuario correcto aunque pague con otro email.
 * Ver: LemonSqueezy → "Prefilling checkout fields" y "Passing custom data".
 */
export function buildCheckoutUrl(userId: string | null, email: string | null): string {
  if (!CHECKOUT_URL) {
    return `mailto:${CHECKOUT_CONTACT_EMAIL}?subject=${encodeURIComponent(
      "Quiero el lifetime access de Registruti"
    )}`;
  }
  const url = new URL(CHECKOUT_URL);
  if (userId) url.searchParams.set("checkout[custom][user_id]", userId);
  if (email) url.searchParams.set("checkout[email]", email);
  return url.toString();
}

// Detección del error que levanta el trigger de la base cuando se topa el límite,
// para distinguirlo de un error genérico y abrir el paywall en vez de un cartel rojo.
export function isClientLimitError(message?: string | null): boolean {
  return !!message && message.includes("plan_limit_clients");
}

export function isInvoiceLimitError(message?: string | null): boolean {
  return !!message && message.includes("plan_limit_invoices");
}
