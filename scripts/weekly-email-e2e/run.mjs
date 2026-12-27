#!/usr/bin/env node
// Prueba end-to-end del resumen semanal por mail.
//
// Levanta el Supabase de mentira del MCP, un Resend de mentira que guarda lo que
// recibe y la app compilada (`next start`). No sale ningún mail.
//
//   npm run test:email                 # usa la build existente (o compila si no hay)
//   npm run test:email -- --build      # fuerza recompilar
//   npm run test:email -- --out=<dir>  # además guarda ahí el HTML de cada variante

import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SERVICE_ROLE_KEY, startMockSupabase } from "../mcp-e2e/mock-supabase.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const APP_PORT = Number(process.env.EMAIL_E2E_PORT ?? 3941);
const BASE = `http://127.0.0.1:${APP_PORT}`;
const NEXT_BIN = path.join(ROOT, "node_modules", ".bin", "next");
const OUT = process.argv.find((a) => a.startsWith("--out="))?.slice(6);
const CRON_SECRET = "e2e-cron-secret";

const results = [];

async function test(name, fn) {
  try {
    await fn();
    results.push(true);
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push(false);
    console.log(`  ✗ ${name}\n    ${e?.stack ?? e}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg ?? "assertion failed");
}

function eq(actual, expected, msg) {
  const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== b) throw new Error(`${msg ?? "esperaba igualdad"}: ${a} !== ${b}`);
}

/** Intl separa la moneda con espacios duros. */
const norm = (s) => s.replace(/[\u00a0\u202f]/g, " ");

// ---------------------------------------------------------------------------
// Resend de mentira
// ---------------------------------------------------------------------------

async function startMockResend() {
  const state = { requests: [], fail: () => null };
  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const request = { path: req.url, headers: req.headers, body: JSON.parse(raw) };
    state.requests.push(request);
    const failure = state.fail(request, state.requests.length);
    res.writeHead(failure?.status ?? 200, { "content-type": "application/json" });
    res.end(JSON.stringify(failure ? { statusCode: failure.status, name: failure.name, message: "x" } : { id: crypto.randomUUID() }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { state, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
}

// ---------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------

/** Lunes de esta semana en Buenos Aires, más `days`. */
function day(days) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + days);
  return d.toISOString().slice(0, 10);
}

const LONG_AGO = "2020-01-01T00:00:00Z";

async function run(mock, resend) {
  const db = mock.db();
  let seq = 0;

  function reset() {
    for (const t of ["profiles", "clients", "time_entries", "invoices", "weekly_email_settings"]) db[t] = [];
    resend.state.requests = [];
    resend.state.fail = () => null;
  }

  function user({ country = "AR", enabled = true, enabled_at = LONG_AGO, last_sent_week = null } = {}) {
    const n = ++seq;
    const u = { user_id: crypto.randomUUID(), email: `persona${n}@example.com`, token: crypto.randomUUID() };
    if (country) db.profiles.push({ user_id: u.user_id, country });
    db.weekly_email_settings.push({ id: u.user_id, user_id: u.user_id, email: u.email, enabled, enabled_at, unsubscribe_token: u.token, last_sent_week });
    u.settings = () => db.weekly_email_settings.find((s) => s.user_id === u.user_id);
    u.client = (name, hourly_rate, currency) => {
      const id = crypto.randomUUID();
      db.clients.push({ id, user_id: u.user_id, name, hourly_rate, currency, archived: false });
      return id;
    };
    u.entry = (client_id, entry_date, duration_minutes, extra = {}) =>
      db.time_entries.push({ id: crypto.randomUUID(), user_id: u.user_id, client_id, entry_date, duration_minutes, description: "Detalle secreto", billable: true, invoice_id: null, ...extra });
    return u;
  }

  /** Alguien con de todo: dos monedas, horas viejas, facturadas, no facturables y sin tarifa. */
  function fullUser() {
    const u = user();
    const acme = u.client("Acme Secreta", 80, "USD");
    const globex = u.client("Globex Secreta", 45000, "ARS");
    const nuevo = u.client("Sin Tarifa Secreta", 0, "ARS");
    u.entry(acme, day(0), 150); // 2:30 → USD 200
    u.entry(acme, day(-10), 90); // 1:30 → USD 120, de otra semana
    u.entry(acme, day(1), 60, { billable: false });
    u.entry(acme, day(1), 60, { invoice_id: crypto.randomUUID() });
    u.entry(globex, day(6), 120); // domingo: sigue siendo esta semana → ARS 90.000
    u.entry(nuevo, day(2), 45);
    return u;
  }

  const cron = async (auth = `Bearer ${CRON_SECRET}`) => {
    const res = await fetch(`${BASE}/api/cron/weekly-email`, { headers: auth ? { authorization: auth } : {} });
    const text = await res.text();
    return { status: res.status, body: text.startsWith("{") ? JSON.parse(text) : text };
  };
  const sent = () => resend.state.requests.map((r) => r.body.to[0]);
  const save = (name, html) => OUT && fs.writeFileSync(path.join(OUT, `${name}.html`), html);

  await test("sin el secreto del cron no hace nada", async () => {
    reset();
    fullUser();
    eq((await cron(null)).status, 401);
    eq((await cron("Bearer otra-cosa")).status, 401);
    eq(sent(), []);
  });

  await test("a quien no lo activó no le llega", async () => {
    reset();
    user({ enabled: false });
    eq(await cron(), { status: 200, body: { sent: 0, skipped: 0, failed: 0 } });
    eq(sent(), []);
  });

  await test("manda los totales, sin nombres de clientes ni descripciones", async () => {
    reset();
    const u = fullUser();
    eq(await cron(), { status: 200, body: { sent: 1, skipped: 0, failed: 0 } });
    const [{ path: url, headers, body }] = resend.state.requests;
    save("completo", body.html);
    eq(url, "/emails");
    eq(headers.authorization, "Bearer re_e2e");
    eq(headers["idempotency-key"], `weekly-email/${u.user_id}/${day(0)}`);
    eq(body.from, "Registruti <hola@registruti.app>");
    eq(body.to, [u.email]);
    // 2:30 + 1:00 + 1:00 + 2:00 + 0:45. La de hace 10 días no es de esta semana.
    eq(body.subject, "Tu semana: 7:15 h cargadas");
    // Sin facturar: 2:30 + 1:30 + 2:00 + 0:45.
    for (const part of [norm(body.html), norm(body.text)]) {
      for (const expected of ["7:15", "6:45", "US$ 320,00", "$ 90.000,00", "0:45 h son de clientes sin tarifa"]) {
        assert(part.includes(expected), `falta "${expected}"`);
      }
      assert(!/Secret/i.test(part), "se filtró un nombre o una descripción");
      assert(part.includes(`/api/email/unsubscribe?token=${u.token}`), "falta el link de baja");
    }
    assert(!/\$/.test(norm(body.subject)), "el asunto no lleva montos");
    eq(body.headers["List-Unsubscribe"], `<https://registruti.app/api/email/unsubscribe?token=${u.token}>`);
    eq(body.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    eq(u.settings().last_sent_week, day(0));
  });

  await test("una segunda corrida en la misma semana no repite el mail", async () => {
    eq(await cron(), { status: 200, body: { sent: 0, skipped: 1, failed: 0 } });
    eq(sent().length, 1);
  });

  await test("suma todas las horas aunque pasen el Max rows de Supabase", async () => {
    reset();
    const u = user();
    const c = u.client("Acme", 60, "USD");
    for (let i = 0; i < 2100; i++) u.entry(c, day(-300), 15);
    u.entry(c, day(0), 60);
    await cron();
    // 2100 × 0:15 + 1:00 = 526 h × USD 60
    assert(norm(resend.state.requests[0].body.text).includes("US$ 31.560,00"), resend.state.requests[0].body.text);
  });

  await test("formatea los montos con el país de cada persona", async () => {
    reset();
    for (const country of ["MX", "AR", null]) {
      const u = user({ country });
      u.entry(u.client("Acme", 1000, "USD"), day(0), 90);
    }
    await cron();
    const [mx, ar, none] = resend.state.requests.map((r) => norm(r.body.text));
    assert(mx.includes("USD 1,500.00"), mx);
    assert(ar.includes("US$ 1.500,00"), ar);
    assert(none.includes("US$ 1.500,00"), none);
  });

  await test("semana sin horas: recordatorio, con lo pendiente de antes", async () => {
    reset();
    const u = user();
    u.entry(u.client("Acme", 80, "USD"), day(-7), 60);
    await cron();
    const { body } = resend.state.requests[0];
    save("sin-horas", body.html);
    eq(body.subject, "Todavía no cargaste horas esta semana");
    assert(norm(body.text).includes("US$ 80,00"));
  });

  await test("todo facturado: sin montos ni botón de invoice", async () => {
    reset();
    const u = user();
    u.entry(u.client("Acme", 80, "USD"), day(0), 60, { invoice_id: crypto.randomUUID() });
    await cron();
    const { body } = resend.state.requests[0];
    save("todo-facturado", body.html);
    assert(body.text.includes("No tenés horas pendientes de facturar."));
    assert(!body.html.includes("Crear invoice") && !body.html.includes("Pendiente de facturar"));
  });

  await test("cuatro semanas sin cargar horas: se pausa, salvo recién activado", async () => {
    reset();
    const gone = user();
    gone.entry(gone.client("Acme", 80, "USD"), day(-22), 60);
    const back = user();
    back.entry(back.client("Acme", 80, "USD"), day(-21), 60);
    const fresh = user({ enabled_at: new Date().toISOString() });
    eq((await cron()).body, { sent: 2, skipped: 1, failed: 0 });
    eq(sent(), [back.email, fresh.email]);
    eq(gone.settings().last_sent_week, null);
  });

  await test("un error de Resend no corta al resto ni marca la semana", async () => {
    reset();
    const [bad, ok] = [fullUser(), fullUser()];
    resend.state.fail = (r) => (r.body.to[0] === bad.email ? { status: 422, name: "validation_error" } : null);
    eq(await cron(), { status: 500, body: { sent: 1, skipped: 0, failed: 1 } });
    eq(sent(), [bad.email, ok.email]); // un 422 no se reintenta
    eq([bad.settings().last_sent_week, ok.settings().last_sent_week], [null, day(0)]);
  });

  await test("reintenta una caída de Resend con la misma clave", async () => {
    reset();
    fullUser();
    resend.state.fail = (_, n) => (n === 1 ? { status: 500, name: "internal_server_error" } : null);
    eq((await cron()).body, { sent: 1, skipped: 0, failed: 0 });
    const keys = resend.state.requests.map((r) => r.headers["idempotency-key"]);
    eq(keys.length, 2);
    eq(keys[0], keys[1]);
  });

  await test("una clave ya usada cuenta como enviada", async () => {
    reset();
    const u = fullUser();
    resend.state.fail = () => ({ status: 409, name: "invalid_idempotent_request" });
    eq((await cron()).body, { sent: 1, skipped: 0, failed: 0 });
    eq(u.settings().last_sent_week, day(0));
  });

  await test("con el cupo diario agotado frena", async () => {
    reset();
    for (let i = 0; i < 3; i++) fullUser();
    resend.state.fail = (_, n) => (n === 2 ? { status: 429, name: "daily_quota_exceeded" } : null);
    eq(await cron(), { status: 500, body: { sent: 1, skipped: 0, failed: 2 } });
    eq(sent().length, 2);
  });

  await test("abrir el link de baja no da de baja; el botón sí", async () => {
    reset();
    const [u, other] = [fullUser(), fullUser()];
    const url = `${BASE}/api/email/unsubscribe?token=${u.token}`;
    const get = await fetch(url);
    const html = await get.text();
    save("baja", html);
    eq(get.status, 200);
    eq(get.headers.get("cache-control"), "no-store");
    assert(html.includes('<form method="post"') && !/posthog|_next/i.test(html), "página con analítica o sin botón");
    eq(u.settings().enabled, true);

    const post = await fetch(url, { method: "POST" });
    save("baja-lista", await post.text());
    eq(post.status, 200);
    eq([u.settings().enabled, other.settings().enabled], [false, true]);
    await cron();
    eq(sent(), [other.email]);
  });

  await test("baja de un clic desde el cliente de mail (RFC 8058)", async () => {
    reset();
    const u = fullUser();
    const res = await fetch(`${BASE}/api/email/unsubscribe?token=${u.token}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    });
    eq(res.status, 200);
    eq(u.settings().enabled, false);
  });

  await test("un token inválido o ajeno no toca nada", async () => {
    reset();
    const u = fullUser();
    for (const token of ["", "x", `${u.token}'`, crypto.randomUUID()]) {
      const res = await fetch(`${BASE}/api/email/unsubscribe?token=${encodeURIComponent(token)}`, { method: "POST" });
      eq(res.status, 404, `token ${token}`);
    }
    eq(u.settings().enabled, true);
  });
}

// Los mails repiten los tokens de globals.css: si cambia uno solo, se despegan.
async function themeTest() {
  await test("los colores y radios del mail son los de globals.css", () => {
    const css = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
    const layout = fs.readFileSync(path.join(ROOT, "src/lib/email/layout.ts"), "utf8");
    const token = (name) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1];
    const value = (name) => layout.match(new RegExp(`\\b${name}: "([^"]+)"`))?.[1];
    for (const [mail, app] of [
      ["brand600", "color-brand-600"],
      ["radiusPaper", "radius-paper"],
      ["radiusControl", "radius-control"],
    ]) {
      assert(token(app), `globals.css ya no define --${app}`);
      eq(value(mail), token(app), mail);
    }
  });
}

async function main() {
  if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID")) || process.argv.includes("--build")) {
    console.log("Compilando la app (next build)…");
    const build = spawnSync(NEXT_BIN, ["build"], { cwd: ROOT, stdio: "inherit" });
    if (build.status !== 0) process.exit(build.status ?? 1);
  }
  if (OUT) fs.mkdirSync(OUT, { recursive: true });

  const mock = await startMockSupabase();
  const resend = await startMockResend();
  const app = spawn(NEXT_BIN, ["start", "-H", "127.0.0.1", "-p", String(APP_PORT)], {
    cwd: ROOT,
    env: {
      ...process.env,
      SUPABASE_URL: mock.url,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
      RESEND_BASE_URL: resend.url,
      RESEND_API_KEY: "re_e2e",
      CRON_SECRET,
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let appLog = "";
  app.stdout.on("data", (d) => (appLog += d));
  app.stderr.on("data", (d) => (appLog += d));

  try {
    await themeTest();
    const start = Date.now();
    for (;;) {
      if (await fetch(`${BASE}/api/cron/weekly-email`).then(() => true, () => false)) break;
      if (Date.now() - start > 90_000) throw new Error("La app no levantó en 90 s");
      await new Promise((r) => setTimeout(r, 300));
    }
    await run(mock, resend);
    await test("los logs no llevan el email de nadie", () => assert(!appLog.includes("@example.com"), appLog));
  } catch (e) {
    console.error(e);
    results.push(false);
  } finally {
    app.kill("SIGTERM");
    await Promise.all([mock.close(), resend.close()]);
  }

  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length} pruebas OK`);
  if (ok < results.length) {
    if (appLog) console.log(`\n--- últimas líneas de next start ---\n${appLog.slice(-4000)}`);
    process.exit(1);
  }
}

main();
