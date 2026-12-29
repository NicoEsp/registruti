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

/** Cualquier `?nombre=`, `#nombre=` o `&nombre=`. El nombre se compara ya decodificado. */
const PARAM_IN_TEXT = /([?&#])([^?&#=\s"'<>]+)=([^&#\s"'<>]*)/gi;

const MAX_DEPTH = 12;

function decodeParamName(name: string): string {
  try {
    return decodeURIComponent(name).toLowerCase();
  } catch {
    return name.toLowerCase();
  }
}

function isSecretParam(name: string): boolean {
  const raw = name.toLowerCase();
  return AUTH_SECRET_PARAMS.has(raw) || AUTH_SECRET_PARAMS.has(decodeParamName(name));
}

function isSecretPropertyKey(name: string): boolean {
  const raw = name.toLowerCase();
  return AUTH_SECRET_PROPERTY_KEYS.has(raw) || AUTH_SECRET_PROPERTY_KEYS.has(decodeParamName(name));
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
  let removedSecret = false;
  const redacted = value.replace(PARAM_IN_TEXT, (match, delimiter, name, _value, offset, source) => {
    if (!isSecretParam(name)) return match;
    removedSecret = true;
    // `?code=secreto&utm_source=mail` tiene que quedar `?utm_source=mail`, no `&utm_source=mail`.
    if (delimiter === "?" && source[offset + match.length] === "&") return "?";
    return "";
  });
  // Sin un secreto sacado, el texto tiene que quedar igual: "Continue?", "C#" o "Tom && Jerry".
  if (!removedSecret) return value;
  return redacted
    .replace(/\?&+/g, "?")
    .replace(/\?(?=["'<>\s]|$)/g, "")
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
  if (looksLikeUrl(key) || key.includes("?") || key.includes("#") || key.includes("%")) {
    return sanitizeAnalyticsUrl(key);
  }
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
  // Más allá de este nivel no se copia el subárbol: un objeto crudo podría
  // llevar `access_token`. Los strings ya se sanearon arriba, en cualquier profundidad.
  if (depth >= MAX_DEPTH) return Array.isArray(value) ? [] : {};

  const visited = seen ?? new WeakSet<object>();
  if (visited.has(value)) return value;
  visited.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAnalyticsValue(item, depth + 1, visited));
  }

  const input = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  for (const [rawKey, rawVal] of Object.entries(input)) {
    if (isSecretPropertyKey(rawKey)) continue;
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
  try {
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
  } catch {
    // Si el saneado falla, no se manda el evento: podría llevar un token.
    // PostHog también descarta el evento cuando before_send tira.
    return null;
  }
}
