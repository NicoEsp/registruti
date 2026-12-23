// Destino al que volver después de iniciar sesión.
//
// El login vuelve a /auth/callback (Google o el magic link). Para flujos que
// arrancan afuera de la app —el pago del Lifetime, la autorización OAuth del
// MCP que abre Claude— hay que retomar donde el usuario estaba. Se guarda en
// localStorage (sobrevive al viaje a Google y al mail, si el link se abre en
// el mismo navegador) con vencimiento corto, y se consume una sola vez.

const KEY = "registruti:post-login-next";
const MAX_AGE_MS = 15 * 60 * 1000;

/** Solo paths relativos del propio sitio: nada de open redirects. */
export function isSafeNextPath(path: unknown): path is string {
  return (
    typeof path === "string" &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.startsWith("/\\") &&
    path.length < 4000
  );
}

/**
 * El `next` del login apunta al checkout del Lifetime (`/settings?upgrade=1`).
 * Se lee igual que el resto de destinos: solo paths seguros del sitio, y
 * `upgrade=1` como query de `/settings`, no un substring suelto.
 */
export function isLifetimeCheckoutNext(path: unknown): boolean {
  if (!isSafeNextPath(path)) return false;
  // URL separa query y fragmento: `/settings?upgrade=1#plan` sigue siendo
  // upgrade=1. Cortar en `?` metía el hash dentro del valor.
  let url: URL;
  try {
    url = new URL(path, "https://registruti.app");
  } catch {
    return false;
  }
  if (url.origin !== "https://registruti.app" || url.pathname !== "/settings") return false;
  return url.searchParams.get("upgrade") === "1";
}

/** Destino que abre solo el checkout del Lifetime. */
export const LIFETIME_CHECKOUT_PATH = "/settings?upgrade=1";

/**
 * Adónde vuelve el magic link. Si la persona viene a pagar el Lifetime, el
 * destino va en la URL: el mail se puede abrir en otro navegador (lo pidió desde
 * Instagram y lo abre en Safari), donde el localStorage de acá no existe.
 *
 * Solo el checkout, con path fijo: ningún otro `next` viaja por mail. Supabase
 * acepta el query porque el origen es el del Site URL; si no lo aceptara, el
 * link vuelve a la landing y vale lo guardado con `setPostLoginNext`.
 */
export function magicLinkRedirectTo(origin: string, search: string): string {
  const callback = `${origin}/auth/callback`;
  if (!isLifetimeCheckoutNext(new URLSearchParams(search).get("next"))) return callback;
  return `${callback}?next=${encodeURIComponent(LIFETIME_CHECKOUT_PATH)}`;
}

/** `/login` o `/login?next=…` si el destino es un path seguro del sitio. */
export function loginHref(next: string | null | undefined): string {
  if (!isSafeNextPath(next)) return "/login";
  return `/login?next=${encodeURIComponent(next)}`;
}

export function setPostLoginNext(path: string): void {
  if (!isSafeNextPath(path)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    /* storage bloqueado: el usuario cae en /tracker como siempre */
  }
}

export function peekPostLoginNext(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof at !== "number" || Date.now() - at > MAX_AGE_MS || !isSafeNextPath(path)) {
      localStorage.removeItem(KEY);
      return null;
    }
    return path;
  } catch {
    return null;
  }
}

export function consumePostLoginNext(): string | null {
  const path = peekPostLoginNext();
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nada */
  }
  return path;
}

/**
 * Adónde entrar después del login. Se consume una sola vez.
 *
 * Gana el `next` de la query si es un path del sitio (`/login?next=/settings?upgrade=1`).
 * Si no, el path guardado con `setPostLoginNext`, que es el que cruza el redirect
 * de Google: la Redirect URL de Supabase es exacta y un query en `/auth/callback`
 * puede no matchear la allowlist. Sin destino, /tracker.
 */
export function takePostLoginDestination(search: string): string {
  const next = new URLSearchParams(search).get("next");
  const stored = consumePostLoginNext();
  if (isSafeNextPath(next)) return next;
  return stored ?? "/tracker";
}

const LAST_PATH_KEY = "registruti:last-path";

/**
 * Última pantalla interna antes de /login. La navegación del cliente no
 * actualiza `document.referrer`, y el evento `login_google_clicked` necesita
 * saber de dónde vino el clic.
 */
export function rememberInternalPath(path: string): void {
  if (!isSafeNextPath(path)) return;
  // Solo el path. Un query de reset o invitación no tiene que quedar en
  // sessionStorage ni salir después como `from` a PostHog.
  const pathname = path.split("?")[0] ?? "";
  if (!isSafeNextPath(pathname) || pathname === "/login" || pathname.startsWith("/auth/")) return;
  try {
    sessionStorage.setItem(LAST_PATH_KEY, pathname);
  } catch {
    /* storage bloqueado */
  }
}

/** Path interno previo, o el referrer del mismo origen si no hay nada guardado. */
export function readPreviousPath(): string {
  try {
    const path = sessionStorage.getItem(LAST_PATH_KEY);
    const pathname = typeof path === "string" ? (path.split("?")[0] ?? "") : "";
    if (isSafeNextPath(pathname) && pathname !== "/login" && !pathname.startsWith("/auth/")) {
      return pathname;
    }
  } catch {
    /* nada */
  }
  if (typeof document === "undefined" || !document.referrer) return "";
  try {
    const url = new URL(document.referrer);
    if (typeof window === "undefined" || url.origin !== window.location.origin) return "";
    if (!isSafeNextPath(url.pathname) || url.pathname === "/login") return "";
    return url.pathname;
  } catch {
    return "";
  }
}

/**
 * Valor de `from` en `login_google_clicked`: la pantalla anterior, o el
 * `next` de la query si no hay una.
 */
function pathnameOnly(path: string): string {
  const pathname = path.split("?")[0] ?? "";
  return isSafeNextPath(pathname) ? pathname : "";
}

export function loginClickFrom(search: string): string {
  const previous = pathnameOnly(readPreviousPath());
  if (previous) return previous;
  const next = new URLSearchParams(search).get("next");
  if (next) {
    const path = pathnameOnly(next);
    if (path) return path;
  }
  return pathnameOnly(peekPostLoginNext() ?? "");
}

/**
 * Origen y CTA de `login_page_viewed`. `from` es la pantalla anterior.
 * `cta` nombra el destino del `next` sin mandar la query cruda: el pago del
 * Lifetime, la autorización de una app, el path, o `direct` si no hay destino.
 */
export function loginPageViewProps(search: string): { from: string; cta: string } {
  const from = loginClickFrom(search);
  const next = new URLSearchParams(search).get("next");
  if (!isSafeNextPath(next)) return { from, cta: "direct" };
  if (isLifetimeCheckoutNext(next)) return { from, cta: "lifetime" };
  const pathname = pathnameOnly(next);
  if (pathname.startsWith("/oauth")) return { from, cta: "mcp" };
  return { from, cta: pathname || "direct" };
}
