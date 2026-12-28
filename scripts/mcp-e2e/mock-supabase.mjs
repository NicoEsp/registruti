// Supabase de mentira para la prueba end-to-end del MCP (scripts/mcp-e2e/run.mjs).
//
// Implementa lo justo de PostgREST (GET/POST/PATCH/DELETE con filtros eq/is/
// lt/gte/lte/in, select, order, limit/offset, Prefer: return=representation y
// count=exact, Accept de objeto único) y del endpoint GET /auth/v1/user de
// GoTrue, sobre tablas en memoria con la misma forma que las de producción.
// Como PostgREST, corta cada GET en "Max rows" (1000, igual que el default de
// Supabase; se cambia con /__test/max-rows). Sin dependencias.
//
// También sirve un Client ID Metadata Document (/cimd/claude.json) y unos
// endpoints /__test/* para manipular el estado desde la prueba.

import http from "node:http";
import crypto from "node:crypto";

export const USER = { id: "11111111-1111-4111-8111-111111111111", email: "e2e@registruti.app" };
export const USER_JWT = "e2e-user-jwt";
export const SERVICE_ROLE_KEY = "e2e-service-role-key";

const CASCADES = {
  // tabla borrada → [tabla hija, columna FK, acción]
  oauth_grants: [
    ["mcp_tokens", "grant_id", "delete"],
    ["oauth_refresh_tokens", "grant_id", "delete"],
    ["oauth_codes", "grant_id", "set-null"],
  ],
};

const UNIQUE = {
  mcp_tokens: ["token_hash"],
  oauth_codes: ["code_hash"],
  oauth_refresh_tokens: ["token_hash"],
  oauth_clients: ["id"],
};

function seed() {
  // "Hoy" en la zona del usuario de prueba (perfil AR), igual que el server: con
  // la fecha UTC, entre las 21 y las 24 de Buenos Aires las entradas sembradas
  // caerían en "mañana" y quedarían fuera de los rangos por defecto.
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const acme = "aaaaaaaa-0000-4000-8000-000000000001";
  const globex = "aaaaaaaa-0000-4000-8000-000000000002";
  const old = "aaaaaaaa-0000-4000-8000-000000000003";
  const invoice = "bbbbbbbb-0000-4000-8000-000000000001";
  return {
    profiles: [{ user_id: USER.id, country: "AR", business_name: "E2E", created_at: now() }],
    clients: [
      { id: acme, user_id: USER.id, name: "Acme", hourly_rate: 50, currency: "USD", color: "#6366f1", archived: false, created_at: now() },
      { id: globex, user_id: USER.id, name: "Globex", hourly_rate: 30000, currency: "ARS", color: "#ec4899", archived: false, created_at: now() },
      { id: old, user_id: USER.id, name: "Old Corp", hourly_rate: 10, currency: "USD", color: "#f59e0b", archived: true, created_at: now() },
    ],
    time_entries: [
      { id: crypto.randomUUID(), user_id: USER.id, client_id: acme, entry_date: today, duration_minutes: 120, description: "Kickoff", billable: true, invoice_id: null, created_at: now() },
      { id: crypto.randomUUID(), user_id: USER.id, client_id: globex, entry_date: today, duration_minutes: 45, description: "Soporte", billable: false, invoice_id: null, created_at: now() },
      // Ya facturada: no cuenta como "sin facturar" y update_time_entry la rechaza.
      { id: crypto.randomUUID(), user_id: USER.id, client_id: acme, entry_date: today, duration_minutes: 60, description: "Facturada", billable: true, invoice_id: invoice, created_at: now() },
    ],
    invoices: [
      // Enviada y vencida hace años: list_invoices la tiene que marcar overdue.
      { id: invoice, user_id: USER.id, client_id: acme, invoice_number: "INV-0001", period_start: today, period_end: today, issue_date: today, due_date: "2020-01-31", status: "sent", hourly_rate: 50, currency: "USD", total_minutes: 60, total_amount: 50, notes: null, share_token: "e2e-share-token", created_at: now() },
    ],
    mcp_tokens: [],
    oauth_clients: [],
    oauth_codes: [],
    oauth_grants: [],
    oauth_refresh_tokens: [],
    // Los llena scripts/email-e2e. `email` va en la fila porque el mock no tiene
    // auth.users.
    email_settings: [],
    invoice_reminders: [],
    reminder_recipients: [],
    invoice_reminder_sends: [],
    app_config: [],
  };
}

function now() {
  return new Date().toISOString();
}

function compare(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

function applyFilter(rows, key, raw) {
  const m = raw.match(/^(eq|neq|gt|gte|lt|lte|is|in)\.([\s\S]*)$/);
  if (!m) throw new Error(`Filtro PostgREST no soportado por el mock: ${key}=${raw}`);
  const [, op, val] = m;
  return rows.filter((row) => {
    const v = row[key];
    switch (op) {
      case "eq":
        return v != null && String(v) === val;
      case "neq":
        return String(v) !== val;
      case "gt":
        return v != null && compare(v, val) > 0;
      case "gte":
        return v != null && compare(v, val) >= 0;
      case "lt":
        return v != null && compare(v, val) < 0;
      case "lte":
        return v != null && compare(v, val) <= 0;
      case "is":
        if (val === "null") return v == null;
        if (val === "true") return v === true;
        if (val === "false") return v === false;
        return false;
      case "in": {
        const list = val
          .replace(/^\(|\)$/g, "")
          .split(",")
          .map((s) => s.trim().replace(/^"|"$/g, ""));
        return list.includes(String(v));
      }
      default:
        return false;
    }
  });
}

const RESERVED = new Set(["select", "order", "limit", "offset", "columns", "on_conflict"]);

function project(row, select) {
  if (!select || select.trim() === "*") return { ...row };
  const cols = select.split(",").map((c) => c.trim()).filter(Boolean);
  const out = {};
  for (const c of cols) out[c] = row[c] ?? null;
  return out;
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

export const DEFAULT_MAX_ROWS = 1000;

export async function startMockSupabase({ verbose = false } = {}) {
  let db = seed();
  let maxRows = DEFAULT_MAX_ROWS;
  const log = (...args) => verbose && console.log("[mock-supabase]", ...args);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const send = (status, payload, headers = {}) => {
      res.writeHead(status, { "content-type": "application/json", ...headers });
      res.end(payload === undefined ? "" : JSON.stringify(payload));
    };
    const rawBody = await readBody(req);
    log(req.method, url.pathname + url.search, rawBody.slice(0, 200));

    // --- GoTrue: usuario a partir del JWT ---------------------------------
    if (url.pathname === "/auth/v1/user") {
      const auth = req.headers.authorization ?? "";
      if (auth === `Bearer ${USER_JWT}`) {
        return send(200, { id: USER.id, aud: "authenticated", role: "authenticated", email: USER.email, app_metadata: {}, user_metadata: {}, created_at: now() });
      }
      return send(401, { code: 401, msg: "invalid JWT", error_code: "bad_jwt" });
    }

    // --- Client ID Metadata Document --------------------------------------
    if (url.pathname === "/cimd/claude.json") {
      const self = `http://127.0.0.1:${server.address().port}/cimd/claude.json`;
      return send(200, {
        client_id: self,
        client_name: "Claude (CIMD)",
        client_uri: "https://claude.ai",
        redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      });
    }

    // --- Control de la prueba ---------------------------------------------
    if (url.pathname.startsWith("/__test/")) {
      const body = rawBody ? JSON.parse(rawBody) : {};
      switch (url.pathname) {
        case "/__test/db":
          return send(200, db);
        case "/__test/reset":
          db = seed();
          maxRows = DEFAULT_MAX_ROWS;
          return send(200, { ok: true });
        case "/__test/max-rows":
          maxRows = body.max_rows ?? DEFAULT_MAX_ROWS;
          return send(200, { ok: true, max_rows: maxRows });
        case "/__test/seed-entries":
          for (const e of body.entries) {
            db.time_entries.push({ id: crypto.randomUUID(), user_id: USER.id, description: null, billable: true, invoice_id: null, created_at: now(), ...e });
          }
          return send(200, { ok: true, count: body.entries.length });
        case "/__test/expire-access-tokens": {
          const past = new Date(Date.now() - 60_000).toISOString();
          for (const t of db.mcp_tokens) if (t.grant_id) t.expires_at = past;
          return send(200, { ok: true });
        }
        case "/__test/rotate-back": {
          // Simula que la rotación fue hace mucho: el refresh viejo ya no vale.
          const long = new Date(Date.now() - 10 * 60_000).toISOString();
          for (const t of db.oauth_refresh_tokens) if (t.rotated_at) t.rotated_at = long;
          return send(200, { ok: true });
        }
        case "/__test/seed-token":
          db.mcp_tokens.push({ id: crypto.randomUUID(), user_id: USER.id, token_hash: body.token_hash, name: body.name ?? "personal", created_at: now(), last_used_at: null, expires_at: null, grant_id: null, scope: null });
          return send(200, { ok: true });
        default:
          return send(404, { error: "unknown test endpoint" });
      }
    }

    // --- RPC: registro atómico de clientes (misma semántica que la función SQL)
    if (url.pathname === "/rest/v1/rpc/oauth_register_client") {
      if (req.headers.apikey !== SERVICE_ROLE_KEY) return send(401, { message: "Invalid API key" });
      const a = JSON.parse(rawBody);
      const since = new Date(Date.now() - 60 * 60_000).toISOString();
      const recent = db.oauth_clients.filter((c) => c.created_at >= since);
      if (a.p_ip_hash != null && recent.filter((c) => c.ip_hash === a.p_ip_hash).length >= a.p_ip_limit) {
        return send(200, "ip_limited");
      }
      if (recent.length >= a.p_global_limit) return send(200, "global_limited");
      db.oauth_clients.push({
        id: a.p_id,
        secret_hash: a.p_secret_hash,
        name: a.p_name,
        redirect_uris: a.p_redirect_uris,
        token_endpoint_auth_method: a.p_auth_method,
        grant_types: a.p_grant_types,
        scope: a.p_scope,
        client_uri: a.p_client_uri,
        logo_uri: a.p_logo_uri,
        ip_hash: a.p_ip_hash,
        created_at: now(),
        last_used_at: null,
      });
      return send(200, "ok");
    }

    // --- RPC: invoice desde el MCP (misma semántica que create_invoice_for_user)
    if (url.pathname === "/rest/v1/rpc/create_invoice_for_user") {
      if (req.headers.apikey !== SERVICE_ROLE_KEY) return send(401, { message: "Invalid API key" });
      const a = JSON.parse(rawBody);
      const fail = (message) => send(400, { code: "P0001", message });
      const c = db.clients.find((x) => x.id === a.p_client_id && x.user_id === a.p_user_id);
      if (!c) return fail("invoice_client_not_found: el cliente no existe");
      if (c.archived) return fail("invoice_client_archived: el cliente está archivado");
      if (c.hourly_rate <= 0) return fail("invoice_zero_rate: el cliente no tiene tarifa por hora");
      if (c.hourly_rate !== a.p_expected_rate || c.currency !== a.p_expected_currency) {
        return fail("invoice_rate_changed: la tarifa o la moneda del cliente cambió");
      }
      const same = (t, e) =>
        t.id === e.id && t.entry_date === e.entry_date && t.duration_minutes === e.duration_minutes && t.description === e.description;
      const entries = db.time_entries.filter(
        (t) =>
          a.p_entries.some((e) => same(t, e)) && t.user_id === a.p_user_id && t.client_id === c.id && t.billable &&
          t.invoice_id == null && t.entry_date >= a.p_period_start && t.entry_date <= a.p_period_end
      );
      const minutes = entries.reduce((s, t) => s + t.duration_minutes, 0);
      if (entries.length !== a.p_entries.length) {
        return fail("invoice_entries_changed: las horas del período cambiaron");
      }
      const id = crypto.randomUUID();
      const invoice = {
        id, user_id: a.p_user_id, client_id: c.id,
        invoice_number: `INV-${String(db.invoices.length + 1).padStart(4, "0")}`,
        period_start: a.p_period_start, period_end: a.p_period_end, issue_date: now().slice(0, 10),
        due_date: a.p_due_date, status: "draft", hourly_rate: c.hourly_rate, currency: c.currency,
        total_minutes: minutes, total_amount: Math.round((minutes * Math.round(c.hourly_rate * 100)) / 60) / 100,
        notes: a.p_notes, share_token: crypto.randomUUID(), created_at: now(),
      };
      db.invoices.push(invoice);
      for (const t of entries) t.invoice_id = id;
      return send(200, invoice);
    }

    // --- RPC: destinatarios de los mails (misma semántica que las funciones SQL)
    if (url.pathname === "/rest/v1/rpc/weekly_email_recipients") {
      if (req.headers.apikey !== SERVICE_ROLE_KEY) return send(401, { message: "Invalid API key" });
      const since = new Date(Date.now() - 28 * 86_400_000).toISOString();
      return send(
        200,
        db.email_settings
          .filter(
            (s) =>
              s.enabled &&
              s.email &&
              ((s.enabled_at && s.enabled_at > since) ||
                db.time_entries.some((t) => t.user_id === s.user_id && t.created_at > since))
          )
          .map((s) => ({ ...s, country: db.profiles.find((p) => p.user_id === s.user_id)?.country ?? null }))
      );
    }
    if (url.pathname === "/rest/v1/rpc/first_hour_email_recipients") {
      if (req.headers.apikey !== SERVICE_ROLE_KEY) return send(401, { message: "Invalid API key" });
      const hours = (iso) => (Date.now() - Date.parse(iso)) / 3_600_000;
      return send(
        200,
        db.email_settings.filter((s) => {
          const first = db.clients.filter((c) => c.user_id === s.user_id).map((c) => c.created_at).sort()[0];
          return (
            first && hours(first) >= 3 && hours(first) < 27 &&
            s.enabled && s.email && !s.first_hour_sent_at &&
            !db.time_entries.some((t) => t.user_id === s.user_id)
          );
        })
      );
    }

    // --- RPC: recordatorios de cobro (misma semántica que las funciones SQL). El
    // plan sale solo de profiles.pro.
    if (/\/rpc\/(invoice_reminders_due|claim_invoice_reminder)$/.test(url.pathname)) {
      if (req.headers.apikey !== SERVICE_ROLE_KEY) return send(401, { message: "Invalid API key" });
      const stages = { "-3": "before", "-2": "before", 0: "due", 1: "due", 7: "overdue", 8: "overdue", 9: "overdue" };
      const today = Date.parse(now().slice(0, 10));
      const due = db.invoices.flatMap((i) => {
        const client = db.clients.find((c) => c.id === i.client_id);
        const profile = db.profiles.find((p) => p.user_id === i.user_id);
        const email = client?.email?.trim().toLowerCase();
        const stage = i.due_date && stages[(today - Date.parse(i.due_date)) / 86_400_000];
        const ok =
          stage && email && i.status === "sent" && profile?.pro && profile.business_name &&
          db.invoice_reminders.some((r) => r.invoice_id === i.id && r.enabled) &&
          !db.reminder_recipients.some((r) => r.user_id === i.user_id && r.email === email && r.opted_out_at) &&
          !db.invoice_reminder_sends.some((s) => s.invoice_id === i.id && s.due_date === i.due_date && s.stage === stage);
        return ok ? [{ i, client, profile, email, stage }] : [];
      });
      if (url.pathname.endsWith("_due")) return send(200, due.map((d) => ({ invoice_id: d.i.id, stage: d.stage })));
      const a = JSON.parse(rawBody);
      const d = due.find((x) => x.i.id === a.p_invoice_id && x.stage === a.p_stage);
      if (!d) return send(200, []);
      const { i, client, profile, email, stage } = d;
      const claimed = { id: crypto.randomUUID(), invoice_id: i.id, stage, due_date: i.due_date, email, created_at: now(), sent_at: null };
      db.invoice_reminder_sends.push(claimed);
      let recipient = db.reminder_recipients.find((r) => r.user_id === i.user_id && r.email === email);
      if (!recipient) {
        recipient = { id: crypto.randomUUID(), user_id: i.user_id, email, unsubscribe_token: crypto.randomUUID(), opted_out_at: null };
        db.reminder_recipients.push(recipient);
      }
      return send(200, [
        {
          send_id: claimed.id, email, client_name: client.contact_name || client.name,
          business_name: profile.business_name, reply_to: profile.email, country: profile.country,
          invoice_number: i.invoice_number, due_date: i.due_date, total_amount: i.total_amount,
          currency: i.currency, share_token: i.share_token, unsubscribe_token: recipient.unsubscribe_token,
        },
      ]);
    }

    // --- PostgREST ---------------------------------------------------------
    const m = url.pathname.match(/^\/rest\/v1\/([a-z_]+)$/);
    if (!m) return send(404, { message: `Not found: ${req.method} ${url.pathname}` });
    const table = m[1];
    if (!(table in db)) return send(404, { code: "42P01", message: `relation "${table}" does not exist` });
    if (req.headers.apikey !== SERVICE_ROLE_KEY) {
      return send(401, { message: "Invalid API key (el mock espera la service role de la prueba)" });
    }

    const prefer = req.headers.prefer ?? "";
    const wantsRepresentation = prefer.includes("return=representation");
    const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    const select = url.searchParams.get("select");

    let rows = db[table];
    for (const [key, raw] of url.searchParams) {
      if (RESERVED.has(key)) continue;
      rows = applyFilter(rows, key, raw);
    }

    const finish = (status, result, headers = {}) => {
      let out = result.map((r) => project(r, select));
      if (wantsObject) {
        if (out.length !== 1) {
          return send(406, { code: "PGRST116", message: `JSON object requested, multiple (or no) rows returned (${out.length})` });
        }
        return send(status, out[0], headers);
      }
      return send(status, out, headers);
    };

    try {
      switch (req.method) {
        case "GET":
        case "HEAD": {
          // order=col.dir[,col.dir...]: varias columnas, en orden de prioridad.
          const order = url.searchParams.get("order");
          if (order) {
            const keys = order.split(",").map((part) => {
              const [col, dir] = part.split(".");
              return { col, sign: dir === "desc" ? -1 : 1 };
            });
            rows = [...rows].sort((a, b) => {
              for (const { col, sign } of keys) {
                const c = compare(a[col], b[col]);
                if (c !== 0) return sign * c;
              }
              return 0;
            });
          }
          const total = rows.length;
          // Como PostgREST: el limit pedido nunca supera "Max rows", y si no
          // se pide ninguno igual se corta ahí, sin error ni aviso.
          const offset = Number(url.searchParams.get("offset") ?? 0);
          const limit = url.searchParams.get("limit");
          const take = Math.min(limit == null ? Infinity : Number(limit), maxRows);
          // Con count=exact y un offset pasado el final, PostgREST no devuelve
          // una lista vacía: responde 416 (PGRST103).
          if (prefer.includes("count=") && offset > total) {
            return send(
              416,
              {
                code: "PGRST103",
                details: `An offset of ${offset} was requested, but there are only ${total} rows.`,
                hint: null,
                message: "Requested range not satisfiable",
              },
              { "content-range": `*/${total}` }
            );
          }
          rows = rows.slice(offset, offset + take);
          // Prefer: count=exact → Content-Range: desde-hasta/total (postgrest-js lee el total).
          const headers = prefer.includes("count=")
            ? { "content-range": `${rows.length ? `${offset}-${offset + rows.length - 1}` : "*"}/${total}` }
            : {};
          if (req.method === "HEAD") {
            res.writeHead(200, { "content-type": "application/json", ...headers });
            res.end();
            return;
          }
          return finish(200, rows, headers);
        }
        case "POST": {
          const parsed = JSON.parse(rawBody);
          const values = Array.isArray(parsed) ? parsed : [parsed];
          const inserted = [];
          for (const v of values) {
            const row = { id: crypto.randomUUID(), created_at: now(), ...v };
            for (const col of UNIQUE[table] ?? []) {
              if (db[table].some((r) => r[col] === row[col])) {
                return send(409, { code: "23505", message: `duplicate key value violates unique constraint "${table}_${col}_key"` });
              }
            }
            db[table].push(row);
            inserted.push(row);
          }
          if (!wantsRepresentation) return send(201, undefined);
          return finish(201, inserted);
        }
        case "PATCH": {
          const patch = JSON.parse(rawBody);
          for (const row of rows) Object.assign(row, patch);
          // Prefer: count=exact → Content-Range: */filas afectadas, como PostgREST.
          const headers = prefer.includes("count=") ? { "content-range": `*/${rows.length}` } : {};
          if (!wantsRepresentation) return send(204, undefined, headers);
          return finish(200, rows, headers);
        }
        case "DELETE": {
          const ids = new Set(rows.map((r) => r.id));
          const deleted = rows;
          db[table] = db[table].filter((r) => !ids.has(r.id));
          for (const [child, fk, action] of CASCADES[table] ?? []) {
            if (action === "delete") db[child] = db[child].filter((r) => !ids.has(r[fk]));
            else for (const r of db[child]) if (ids.has(r[fk])) r[fk] = null;
          }
          if (!wantsRepresentation) return send(204, undefined);
          return finish(200, deleted);
        }
        default:
          return send(405, { message: "method not allowed" });
      }
    } catch (e) {
      return send(500, { message: e instanceof Error ? e.message : String(e) });
    }
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  return {
    url: `http://127.0.0.1:${port}`,
    db: () => db,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
