// Destino al que volver después de iniciar sesión.
//
// El login es un redirect a Google y de vuelta a /auth/callback, que siempre
// entraba a /tracker. Para flujos que arrancan afuera de la app —la pantalla
// de autorización OAuth del MCP, que abre Claude— hay que retomar donde el
// usuario estaba. Se guarda en localStorage (sobrevive al viaje a Google y
// funciona en los in-app browsers de mobile) con vencimiento corto, y se
// consume una sola vez.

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
  const pathname = path.split("?")[0];
  if (pathname === "/login" || pathname.startsWith("/auth/")) return;
  // En /oauth el query trae state y code_challenge: alcanza el path.
  const stored = pathname.startsWith("/oauth/") ? pathname : path;
  try {
    sessionStorage.setItem(LAST_PATH_KEY, stored);
  } catch {
    /* storage bloqueado */
  }
}

/** Path interno previo, o el referrer del mismo origen si no hay nada guardado. */
export function readPreviousPath(): string {
  try {
    const path = sessionStorage.getItem(LAST_PATH_KEY);
    if (isSafeNextPath(path) && path.split("?")[0] !== "/login") return path;
  } catch {
    /* nada */
  }
  if (typeof document === "undefined" || !document.referrer) return "";
  try {
    const url = new URL(document.referrer);
    if (typeof window === "undefined" || url.origin !== window.location.origin) return "";
    const path = `${url.pathname}${url.search}`;
    if (!isSafeNextPath(path) || path.split("?")[0] === "/login") return "";
    return path;
  } catch {
    return "";
  }
}

/**
 * Valor de `from` en `login_google_clicked`: la pantalla anterior, o el
 * `next` de la query si no hay una.
 */
export function loginClickFrom(search: string): string {
  const previous = readPreviousPath();
  if (previous) return previous;
  const next = new URLSearchParams(search).get("next");
  if (isSafeNextPath(next)) return next;
  return peekPostLoginNext() ?? "";
}
