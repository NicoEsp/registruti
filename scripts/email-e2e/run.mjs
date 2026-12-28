#!/usr/bin/env node
// Prueba end-to-end de los mails: resumen semanal, aviso de primera hora y
// recordatorios de cobro.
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
/** El del aviso de primera hora: en producción lo genera la migración. */
const DB_SECRET = "e2e-db-secret";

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
    if (failure?.drop) return req.socket.destroy();
    res.writeHead(failure?.status ?? 200, { "content-type": "application/json" });
    res.end(JSON.stringify(failure ? { statusCode: failure.status, name: failure.name, message: "x" } : { id: crypto.randomUUID() }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { state, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
}

// ---------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------

/** Lunes de esta semana en la zona horaria dada, más `days`. */
function day(days, timeZone = "America/Argentina/Buenos_Aires") {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + days);
  return d.toISOString().slice(0, 10);
}

const hoursAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

async function run(mock, resend) {
  const db = mock.db();
  let seq = 0;

  function reset() {
    for (const t of ["profiles", "clients", "time_entries", "invoices", "email_settings", "invoice_reminders", "reminder_recipients", "invoice_reminder_sends"]) db[t] = [];
    db.app_config = [{ key: "email_cron_secret", value: DB_SECRET }];
    resend.state.requests = [];
    resend.state.fail = () => null;
  }

  function user({ country = "AR", enabled = true, enabled_at = null, last_sent_week = null } = {}) {
    const n = ++seq;
    const u = { user_id: crypto.randomUUID(), email: `persona${n}@example.com`, token: crypto.randomUUID() };
    if (country) db.profiles.push({ user_id: u.user_id, country });
    db.email_settings.push({ id: u.user_id, user_id: u.user_id, email: u.email, enabled, enabled_at, unsubscribe_token: u.token, last_sent_week, first_hour_sent_at: null });
    u.settings = () => db.email_settings.find((s) => s.user_id === u.user_id);
    u.client = (name, hourly_rate, currency, created_at = hoursAgo(5)) => {
      const id = crypto.randomUUID();
      db.clients.push({ id, user_id: u.user_id, name, hourly_rate, currency, archived: false, created_at });
      return id;
    };
    u.entry = (client_id, entry_date, duration_minutes, extra = {}) =>
      db.time_entries.push({ id: crypto.randomUUID(), user_id: u.user_id, client_id, entry_date, duration_minutes, description: "Detalle secreto", billable: true, invoice_id: null, created_at: hoursAgo(1), ...extra });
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
  const firstHour = async (auth = `Bearer ${DB_SECRET}`) => {
    const res = await fetch(`${BASE}/api/cron/first-hour-email`, { method: "POST", headers: auth ? { authorization: auth } : {} });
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

  await test("a quien lo apagó no le llega", async () => {
    reset();
    const u = user({ enabled: false });
    u.entry(u.client("Acme", 80, "USD"), day(0), 60);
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
      u.entry(u.client("Acme", 1000, "USD"), day(0, country === "MX" ? "America/Mexico_City" : undefined), 90);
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

  await test("cuatro semanas sin cargar nada: se pausa, salvo quien lo prendió a mano", async () => {
    reset();
    const [gone, back, late, fresh] = [user(), user(), user(), user({ enabled_at: hoursAgo(1) })];
    gone.entry(gone.client("Acme", 80, "USD"), day(0), 60, { created_at: hoursAgo(29 * 24) });
    back.entry(back.client("Acme", 80, "USD"), day(-21), 60, { created_at: hoursAgo(27 * 24) });
    late.entry(late.client("Acme", 80, "USD"), day(-60), 60); // horas viejas cargadas recién
    user(); // activo por defecto, pero nunca cargó nada
    eq((await cron()).body, { sent: 3, skipped: 0, failed: 0 });
    eq(sent(), [back.email, late.email, fresh.email]);
    eq(gone.settings().last_sent_week, null);
  });

  await test("una tarifa que redondea a cero no cuenta como cliente sin tarifa", async () => {
    reset();
    const u = user();
    u.entry(u.client("Acme", 0.01, "USD"), day(0), 15);
    await cron();
    assert(!resend.state.requests[0].body.text.includes("sin tarifa"), resend.state.requests[0].body.text);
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

  await test("con el cupo diario agotado frena, y la segunda pasada completa", async () => {
    reset();
    for (let i = 0; i < 3; i++) fullUser();
    resend.state.fail = (_, n) => (n === 2 ? { status: 429, name: "daily_quota_exceeded" } : null);
    eq(await cron(), { status: 500, body: { sent: 1, skipped: 0, failed: 2 } });
    eq(sent().length, 2);
    // La pasada del sábado, con el cupo renovado: solo a quien le faltó.
    resend.state.fail = () => null;
    resend.state.requests = [];
    eq(await cron(), { status: 200, body: { sent: 2, skipped: 1, failed: 0 } });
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

  await test("primera hora: sin el secreto de la base no hace nada", async () => {
    reset();
    user().client("Acme", 80, "USD");
    eq((await firstHour(null)).status, 401);
    eq((await firstHour(`Bearer ${CRON_SECRET}`)).status, 401);
    db.app_config = [];
    eq((await firstHour("Bearer ")).status, 500);
    eq((await firstHour("Bearer undefined")).status, 500);
    eq(sent(), []);
  });

  await test("primera hora: un mail, una sola vez, sin el nombre del cliente", async () => {
    reset();
    const u = user();
    u.client("Acme Secreta", 80, "USD", hoursAgo(3.1));
    eq(await firstHour(), { status: 200, body: { sent: 1, failed: 0 } });
    const [{ headers, body }] = resend.state.requests;
    save("primera-hora", body.html);
    eq(headers["idempotency-key"], `first-hour-email/${u.user_id}`);
    eq([body.to, body.subject], [[u.email], "Cargá tu primera hora"]);
    for (const part of [body.html, body.text]) {
      assert(part.includes("https://registruti.app/tracker?registrar=1"), "falta el botón");
      assert(part.includes(`/api/email/unsubscribe?token=${u.token}`), "falta el link de baja");
      assert(!/Secret/i.test(part), "se filtró el nombre del cliente");
    }
    eq(body.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    assert(u.settings().first_hour_sent_at, "no quedó marcado");
    eq(await firstHour(), { status: 200, body: { sent: 0, failed: 0 } });
    eq(sent().length, 1);
  });

  await test("primera hora: solo a quien le toca", async () => {
    reset();
    user().client("Recién creado", 80, "USD", hoursAgo(2.9));
    user().client("Cuenta vieja", 80, "USD", hoursAgo(28));
    user(); // sin clientes
    user({ enabled: false }).client("Dado de baja", 80, "USD");
    const logged = user();
    logged.entry(logged.client("Con horas", 80, "USD"), day(-60), 15);
    const due = user();
    due.client("Acme", 80, "USD", hoursAgo(4));
    due.client("Otro", 80, "USD", hoursAgo(0.1)); // cuenta desde el primero
    eq((await firstHour()).body, { sent: 1, failed: 0 });
    eq(sent(), [due.email]);
  });

  await test("primera hora: reintenta después de una caída, no después de un rechazo", async () => {
    reset();
    const [down, invalid] = [user(), user()];
    down.client("Acme", 80, "USD");
    invalid.client("Acme", 80, "USD");
    resend.state.fail = (r) =>
      r.body.to[0] === down.email ? { status: 500, name: "internal_server_error" } : { status: 422, name: "validation_error" };
    eq(await firstHour(), { status: 500, body: { sent: 0, failed: 2 } });
    eq([!!down.settings().first_hour_sent_at, !!invalid.settings().first_hour_sent_at], [false, true]);
    resend.state.fail = () => null;
    resend.state.requests = [];
    eq((await firstHour()).body, { sent: 1, failed: 0 });
    eq(sent(), [down.email]);
  });

  await test("primera hora: con la clave de Resend mal cargada no da a nadie por avisado", async () => {
    reset();
    const u = user();
    u.client("Acme", 80, "USD");
    resend.state.fail = () => ({ status: 400, name: "validation_error" });
    eq(await firstHour(), { status: 500, body: { sent: 0, failed: 1 } });
    eq(u.settings().first_hour_sent_at, null);
    resend.state.fail = () => null;
    eq((await firstHour()).body, { sent: 1, failed: 0 });
  });

  await test("la baja desde el resumen también corta el aviso de primera hora", async () => {
    reset();
    const u = user();
    u.client("Acme", 80, "USD");
    await fetch(`${BASE}/api/email/unsubscribe?token=${u.token}`, { method: "POST" });
    eq((await firstHour()).body, { sent: 0, failed: 0 });
    eq(sent(), []);
  });

  /** Un invoice enviado con recordatorios activos, que vence en `days` días. */
  function reminder(days, { invoice = {}, client = {}, profile = {}, enabled = true } = {}) {
    const n = ++seq;
    const user_id = crypto.randomUUID();
    const client_id = crypto.randomUUID();
    db.profiles.push({ user_id, country: "AR", pro: true, business_name: "Estudio Yo", email: `emisor${n}@example.com`, ...profile });
    db.clients.push({ id: client_id, user_id, name: "Acme", contact_name: "Ana", email: `Cliente${n}@example.com`, ...client });
    const due_date = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    const row = { id: crypto.randomUUID(), user_id, client_id, invoice_number: "INV-0007", due_date, status: "sent", currency: "USD", total_amount: 1250.5, share_token: crypto.randomUUID(), ...invoice };
    db.invoices.push(row);
    db.invoice_reminders.push({ invoice_id: row.id, enabled });
    return row;
  }
  const reminders = async (auth = `Bearer ${CRON_SECRET}`) => {
    const res = await fetch(`${BASE}/api/cron/invoice-reminders`, { headers: auth ? { authorization: auth } : {} });
    const text = await res.text();
    return { status: res.status, body: text.startsWith("{") ? JSON.parse(text) : text };
  };

  await test("recordatorios: sin el secreto del cron no hace nada", async () => {
    reset();
    reminder(0);
    eq((await reminders(null)).status, 401);
    eq((await reminders("Bearer otra-cosa")).status, 401);
    eq(sent(), []);
  });

  await test("recordatorios: al cliente, en nombre de quien emitió y sin nuestra marca", async () => {
    reset();
    const i = reminder(3);
    eq(await reminders(), { status: 200, body: { sent: 1, skipped: 0, failed: 0 } });
    const [{ headers, body }] = resend.state.requests;
    save("recordatorio", body.html);
    const [d, m, y] = [i.due_date.slice(8), i.due_date.slice(5, 7), i.due_date.slice(0, 4)];
    eq(body.from, '"Estudio Yo" <hola@registruti.app>');
    eq(body.reply_to, db.profiles[0].email);
    eq(body.to, [db.clients[0].email.toLowerCase()]);
    eq(body.subject, `El invoice INV-0007 vence el ${d}/${m}/${y} (Estudio Yo)`);
    eq(headers["idempotency-key"], `invoice-reminder/${i.id}/${i.due_date}/before`);
    const token = db.reminder_recipients[0].unsubscribe_token;
    for (const part of [norm(body.html), norm(body.text)]) {
      for (const expected of ["Hola, Ana:", "US$ 1.250,50", `/i/${i.share_token}`, `/api/email/reminders/unsubscribe?token=${token}`]) {
        assert(part.includes(expected), `falta "${expected}"`);
      }
      assert(!/Registruti/.test(part), "lleva nuestra marca");
    }
    eq(body.headers["List-Unsubscribe"], `<https://registruti.app/api/email/reminders/unsubscribe?token=${token}>`);
    assert(db.invoice_reminder_sends[0].sent_at, "no quedó marcado");
    // El mismo día no se repite.
    eq((await reminders()).body, { sent: 0, skipped: 0, failed: 0 });
    eq(sent().length, 1);
  });

  await test("recordatorios: el asunto sigue la fecha del vencimiento", async () => {
    reset();
    for (const days of [0, -1, -7]) reminder(days);
    await reminders();
    const subjects = resend.state.requests.map((r) => r.body.subject);
    assert(subjects[0].includes("vence hoy"), subjects[0]);
    assert(subjects[1].includes("venció el") && subjects[2].includes("venció el"), subjects.join());
  });

  await test("recordatorios: no sale si está pagado, apagado, fuera de fecha o sin lifetime", async () => {
    reset();
    reminder(0, { invoice: { status: "paid" } });
    reminder(0, { invoice: { status: "draft" } });
    reminder(0, { enabled: false });
    reminder(0, { profile: { pro: false } });
    reminder(0, { client: { email: null } });
    for (const days of [4, 1, -2, -6, -10]) reminder(days);
    eq((await reminders()).body, { sent: 0, skipped: 0, failed: 0 });
    eq(sent(), []);
  });

  await test("recordatorios: el nombre del emisor no puede tocar la dirección ni el HTML", async () => {
    reset();
    reminder(0, { profile: { business_name: 'Yo" <otro@malo.com>\r\nBcc: x <b>' } });
    await reminders();
    const { from, html } = resend.state.requests[0].body;
    assert(/^"[^"<>\r\n]*" <hola@registruti\.app>$/.test(from), from);
    assert(!html.includes("<b>") && !html.includes("<otro@malo.com>"), "HTML sin escapar");
  });

  await test("recordatorios: si Resend cae se reintenta; si rechaza la dirección, no", async () => {
    reset();
    reminder(0);
    resend.state.fail = () => ({ status: 500, name: "internal_server_error" });
    eq(await reminders(), { status: 500, body: { sent: 0, skipped: 0, failed: 1 } });
    eq(db.invoice_reminder_sends, []);
    resend.state.fail = () => ({ status: 422, name: "validation_error" });
    eq((await reminders()).body, { sent: 0, skipped: 0, failed: 1 });
    eq(db.invoice_reminder_sends.map((s) => s.sent_at), [null]);
    resend.state.fail = () => null;
    eq((await reminders()).body, { sent: 0, skipped: 0, failed: 0 });
  });

  await test("recordatorios: sin respuesta de Resend no se sabe si salió, y no se repite", async () => {
    reset();
    reminder(0);
    // Un intento sin respuesta alcanza, aunque el siguiente falle con un error claro.
    resend.state.fail = (_, n) => (n === 1 ? { drop: true } : { status: 500, name: "internal_server_error" });
    eq((await reminders()).body, { sent: 0, skipped: 0, failed: 1 });
    eq(db.invoice_reminder_sends.map((s) => s.sent_at), [null]);
    resend.state.fail = () => null;
    eq((await reminders()).body, { sent: 0, skipped: 0, failed: 0 });
  });

  await test("recordatorios: con el cupo agotado frena y libera", async () => {
    reset();
    for (let n = 0; n < 3; n++) reminder(0);
    resend.state.fail = (_, n) => (n === 2 ? { status: 429, name: "daily_quota_exceeded" } : null);
    eq(await reminders(), { status: 500, body: { sent: 1, skipped: 0, failed: 2 } });
    eq(db.invoice_reminder_sends.length, 1);
    resend.state.fail = () => null;
    eq((await reminders()).body, { sent: 2, skipped: 0, failed: 0 });
  });

  await test("recordatorios: el cliente se da de baja solo con el botón", async () => {
    reset();
    const i = reminder(0);
    await reminders();
    const url = `${BASE}/api/email/reminders/unsubscribe?token=${db.reminder_recipients[0].unsubscribe_token}`;
    const get = await fetch(url);
    assert((await get.text()).includes('<form method="post"'));
    eq(db.reminder_recipients[0].opted_out_at, null);
    eq((await fetch(url, { method: "POST" })).status, 200);
    assert(db.reminder_recipients[0].opted_out_at);
    db.invoices.push({ ...i, id: crypto.randomUUID() });
    db.invoice_reminders.push({ invoice_id: db.invoices[1].id, enabled: true });
    eq((await reminders()).body.sent, 0);
    for (const token of ["x", crypto.randomUUID()]) {
      eq((await fetch(`${BASE}/api/email/reminders/unsubscribe?token=${token}`, { method: "POST" })).status, 404);
    }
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
