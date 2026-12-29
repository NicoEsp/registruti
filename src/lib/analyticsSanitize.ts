/**
 * Saca secretos de autenticación de lo que sale hacia analítica.
 *
 * Después del login, Supabase vuelve a `/auth/callback` (o a la landing) con
 * `access_token`, `refresh_token` y a veces `provider_token` en el hash. El
 * pageview propio de la app ya mandaba pathname + query, sin hash; PostHog
 * igual lee `window.location.href` para `$current_url`, `$session_entry_url`,
 * web vitals, heatmaps y el resto de la captura automática. Esos eventos
 * terminaban guardando la URL completa, tokens incluidos.
 *
 * El saneado corre en `before_send` y recorre el evento entero: propiedades
 * de primer nivel, objetos anidados (el payload de `$web_vitals`), `$set` /
 * `$set_once` y las claves de URL de los heatmaps. Los UTM y el resto de la
 * query se conservan.
 */

/** Parámetros de query o hash que nunca tienen que salir del browser. */
const AUTH_SECRET_PARAMS = new Set([
  "access_token",
  "refresh_token",
  "provider_token",
  "provider_refresh_token",
  "id_token",
  "token_hash",
  "token",
  "code",
  "auth_code",
  "otp",
  "password",
  "client_secret",
]);

/**
 * Claves de propiedades cuyo valor es un secreto. `token` queda afuera a
 * propósito: PostHog manda la project API key en `properties.token`, y sin
 * ella el ingest rechaza el evento.
 */
const AUTH_SECRET_PROPERTY_KEYS = new Set([
  "access_token",
  "refresh_token",
  "provider_token",
  "provider_refresh_token",
  "id_token",
  "token_hash",
  "auth_code",
  "client_secret",
]);

const AUTH_SECRET_IN_TEXT =
  /(?:access_token|refresh_token|provider_token|provider_refresh_token|id_token|token_hash|auth_code|client_secret|(?:^|[?&#'"=\s])(?:token|code|otp|password))=/i;

const AUTH_SECRET_PARAM_IN_TEXT =
  /([?&#]|^)(access_token|refresh_token|provider_token|provider_refresh_token|id_token|token_hash|token|code|auth_code|otp|password|client_secret)=([^&#\s"'<>]*)/gi;

const MAX_DEPTH = 12;

function isSecretParam(name: string): boolean {
  return AUTH_SECRET_PARAMS.has(name.toLowerCase());
}

function looksLikeUrl(value: string): boolean {
  return (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("/") ||
    value.startsWith("?") ||
    value.startsWith("#")
  );
}

function stripSecretParams(params: URLSearchParams): boolean {
  let changed = false;
  for (const key of [...params.keys()]) {
    if (isSecretParam(key)) {
      params.delete(key);
      changed = true;
    }
  }
  return changed;
}

function sanitizeHash(hash: string): string {
  if (!hash || hash === "#") return "";
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return "";

  // Hash tipo query de Supabase: `#access_token=...&refresh_token=...`
  // Si aparece un secreto, se tira el fragmento entero: el resto (`type`,
  // `expires_in`) no sirve para analítica y no vale la pena conservarlo.
  if (raw.includes("=")) {
    const params = new URLSearchParams(raw);
    const hadSecret = [...params.keys()].some(isSecretParam);
    if (hadSecret) return "";
    return hash.startsWith("#") ? hash : `#${hash}`;
  }

  return hash.startsWith("#") ? hash : `#${hash}`;
}

function rebuildUrl(url: URL, original: string): string {
  const hash = url.hash === "#" ? "" : url.hash;
  const search = url.search === "?" ? "" : url.search;
  if (original.startsWith("http://") || original.startsWith("https://")) {
    return `${url.origin}${url.pathname}${search}${hash}`;
  }
  if (original.startsWith("/")) {
    return `${url.pathname}${search}${hash}`;
  }
  return `${url.pathname}${search}${hash}`;
}

function sanitizeParsedUrl(value: string): string | null {
  try {
    const base = "https://registruti.app";
    const url = new URL(value, base);
    const searchChanged = stripSecretParams(url.searchParams);
    const nextHash = sanitizeHash(url.hash);
    const trailingEmptyHash = value.endsWith("#");
    const hashChanged =
      trailingEmptyHash || (nextHash !== url.hash && !(url.hash === "" && nextHash === ""));
    if (!searchChanged && !hashChanged) return value;
    url.hash = nextHash;
    return rebuildUrl(url, value);
  } catch {
    return null;
  }
}

function redactSecretParamsInText(value: string): string {
  if (!AUTH_SECRET_IN_TEXT.test(value)) return value;
  AUTH_SECRET_IN_TEXT.lastIndex = 0;
  const redacted = value.replace(AUTH_SECRET_PARAM_IN_TEXT, "");
  return redacted
    .replace(/\?&+/g, "?")
    .replace(/&&+/g, "&")
    .replace(/#&+/g, "#")
    .replace(/[?&#]$/g, "")
    .replace(/\?$/g, "");
}

/** Sanea una URL (absoluta o relativa) y conserva UTM y el resto de la query. */
export function sanitizeAnalyticsUrl(value: string): string {
  if (!value) return value;
  const parsed = looksLikeUrl(value) ? sanitizeParsedUrl(value) : null;
  const base = parsed ?? value;
  return redactSecretParamsInText(base);
}

function sanitizeKey(key: string): string {
  if (looksLikeUrl(key) || AUTH_SECRET_IN_TEXT.test(key)) {
    AUTH_SECRET_IN_TEXT.lastIndex = 0;
    return sanitizeAnalyticsUrl(key);
  }
  AUTH_SECRET_IN_TEXT.lastIndex = 0;
  return key;
}

function mergeSanitizedValues(current: unknown, incoming: unknown): unknown {
  if (Array.isArray(current) && Array.isArray(incoming)) {
    return current.concat(incoming);
  }
  return current ?? incoming;
}

/**
 * Recorre strings, arrays y objetos. Las claves que son URLs (heatmaps) también
 * se sanean, y si dos claves colapsan a la misma URL se juntan los valores.
 */
export function sanitizeAnalyticsValue(value: unknown, depth = 0, seen?: WeakSet<object>): unknown {
  if (value == null) return value;
  if (typeof value === "string") return sanitizeAnalyticsUrl(value);
  if (typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return value;

  const visited = seen ?? new WeakSet<object>();
  if (visited.has(value)) return value;
  visited.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAnalyticsValue(item, depth + 1, visited));
  }

  const input = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  for (const [rawKey, rawVal] of Object.entries(input)) {
    if (AUTH_SECRET_PROPERTY_KEYS.has(rawKey.toLowerCase())) continue;
    const key = sanitizeKey(rawKey);
    const next = sanitizeAnalyticsValue(rawVal, depth + 1, visited);
    output[key] = key in output ? mergeSanitizedValues(output[key], next) : next;
  }
  return output;
}

type AnalyticsCapture = {
  properties?: Record<string, unknown>;
  $set?: Record<string, unknown>;
  $set_once?: Record<string, unknown>;
};

/** Hook `before_send` de PostHog: sanea el evento justo antes de mandarlo. */
export function sanitizePostHogEvent<T extends AnalyticsCapture>(event: T | null): T | null {
  if (!event) return event;
  const next = { ...event };
  if (event.properties) {
    next.properties = sanitizeAnalyticsValue(event.properties) as Record<string, unknown>;
  }
  if (event.$set) {
    next.$set = sanitizeAnalyticsValue(event.$set) as Record<string, unknown>;
  }
  if (event.$set_once) {
    next.$set_once = sanitizeAnalyticsValue(event.$set_once) as Record<string, unknown>;
  }
  return next;
}
