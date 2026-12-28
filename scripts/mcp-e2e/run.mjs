#!/usr/bin/env node
// Prueba end-to-end del servidor MCP de Registruti y de su OAuth.
//
// Levanta un Supabase de mentira (mock-supabase.mjs) y la app compilada
// (`next start`) apuntando a él, y recorre con el SDK oficial de MCP el mismo
// camino que hace Claude al conectar un servidor remoto: 401 → descubrimiento
// (RFC 9728 / 8414) → registro dinámico → autorización con PKCE → canje del
// code → tools → refresh automático al vencer el access token → revocación.
// Después cubre a mano los casos que el SDK no ejercita: consentimiento
// denegado, redirect_uri no registrada, reuso de code, PKCE incorrecto,
// clientes confidenciales, scope de solo lectura, Client ID Metadata Document
// y el token personal de Ajustes.
//
//   npm run test:mcp            # usa la build existente (o compila si no hay)
//   npm run test:mcp -- --build # fuerza recompilar
//   npm run test:mcp -- --verbose

import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { DEFAULT_MAX_ROWS, SERVICE_ROLE_KEY, USER, USER_JWT, startMockSupabase } from "./mock-supabase.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const APP_PORT = Number(process.env.MCP_E2E_PORT ?? 3939);
const BASE = `http://127.0.0.1:${APP_PORT}`;
const MCP_URL = `${BASE}/api/mcp`;
const VERBOSE = process.argv.includes("--verbose");
const NEXT_BIN = path.join(ROOT, "node_modules", ".bin", "next");

// ---------------------------------------------------------------------------
// Mini harness
// ---------------------------------------------------------------------------

const results = [];

async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push({ name, ok: false, error: e });
    console.log(`  ✗ ${name}\n    ${e?.stack ?? e}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg ?? "assertion failed");
}

function eq(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg ?? "esperaba igualdad"}: ${JSON.stringify(actual)} !== ${JSON.stringify(expected)}`);
  }
}

// ---------------------------------------------------------------------------
// Helpers HTTP
// ---------------------------------------------------------------------------

async function waitFor(url, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error(`La app no levantó en ${timeoutMs} ms (${url})`);
}

function sha256Hex(s) {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function pkce() {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

function todayInBuenosAires() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function authorizeApi(decision, params, jwt) {
  const res = await fetch(`${BASE}/api/oauth/authorize`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(jwt ? { authorization: `Bearer ${jwt}` } : {}) },
    body: JSON.stringify({ decision, params }),
  });
  return { status: res.status, body: await res.json() };
}

/** Simula al usuario aprobando en /oauth/authorize; devuelve el code del redirect. */
async function approve(authorizationUrl) {
  const params = Object.fromEntries(new URL(authorizationUrl).searchParams.entries());
  const inspect = await authorizeApi("inspect", params);
  assert(inspect.status === 200, `inspect falló: ${JSON.stringify(inspect.body)}`);
  const approved = await authorizeApi("approve", params, USER_JWT);
  assert(approved.status === 200 && approved.body.redirect, `approve falló: ${JSON.stringify(approved.body)}`);
  const redirect = new URL(approved.body.redirect);
  eq(redirect.searchParams.get("state"), params.state ?? null, "state");
  eq(redirect.searchParams.get("iss"), BASE, "iss");
  const code = redirect.searchParams.get("code");
  assert(code?.startsWith("reg_ac_"), `code raro: ${code}`);
  return { code, redirect, inspect: inspect.body, params };
}

async function registerClient(metadata) {
  const res = await fetch(`${BASE}/api/oauth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(metadata),
  });
  return { status: res.status, body: await res.json() };
}

async function tokenRequest(params, headers = {}) {
  const res = await fetch(`${BASE}/api/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams(params),
  });
  return { status: res.status, body: await res.json() };
}

/** Flujo de autorización a mano (sin SDK): registra PKCE, aprueba y devuelve code + verifier. */
async function manualAuthorize({ clientId, redirectUri, scope, extra = {} }) {
  const { verifier, challenge } = pkce();
  const state = crypto.randomBytes(8).toString("hex");
  const url = new URL(`${BASE}/oauth/authorize`);
  const params = {
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    resource: MCP_URL,
    ...(scope ? { scope } : {}),
    ...extra,
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const { code, inspect } = await approve(url.toString());
  return { code, verifier, state, inspect };
}

async function rpc(token, method, params = {}, id = 1) {
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    // id === null → notificación (sin `id` en el body); `undefined` caería en el default.
    body: JSON.stringify(id === null ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id, method, params }),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}

function toolText(result) {
  assert(!result.isError, `la tool devolvió error: ${JSON.stringify(result.content)}`);
  return result.content[0].text;
}

// ---------------------------------------------------------------------------
// OAuthClientProvider en memoria, como el que usa cualquier cliente MCP.
// ---------------------------------------------------------------------------

class MemoryProvider {
  constructor(redirectUrl, clientMetadata) {
    this._redirectUrl = redirectUrl;
    this._clientMetadata = clientMetadata;
    this.authorizationUrl = null;
    this.clientInfo = undefined;
    this.tokensSaved = undefined;
    this._verifier = undefined;
    this._state = undefined;
  }
  get redirectUrl() {
    return this._redirectUrl;
  }
  get clientMetadata() {
    return this._clientMetadata;
  }
  state() {
    this._state = crypto.randomBytes(8).toString("hex");
    return this._state;
  }
  clientInformation() {
    return this.clientInfo;
  }
  saveClientInformation(info) {
    this.clientInfo = info;
  }
  tokens() {
    return this.tokensSaved;
  }
  saveTokens(tokens) {
    this.tokensSaved = tokens;
  }
  redirectToAuthorization(url) {
    this.authorizationUrl = url.toString();
  }
  saveCodeVerifier(v) {
    this._verifier = v;
  }
  codeVerifier() {
    return this._verifier;
  }
  invalidateCredentials(scope) {
    if (scope === "all" || scope === "tokens") this.tokensSaved = undefined;
    if (scope === "all" || scope === "client") this.clientInfo = undefined;
  }
}

// ---------------------------------------------------------------------------
// Pruebas
// ---------------------------------------------------------------------------

async function runTests(mock) {
  const PRM_PATH = `${BASE}/.well-known/oauth-protected-resource/api/mcp`;

  console.log("\nProtocolo y descubrimiento");

  await test("GET /api/mcp responde 405 con Allow y CORS", async () => {
    const res = await fetch(MCP_URL);
    eq(res.status, 405);
    assert(res.headers.get("allow")?.includes("POST"), "sin Allow");
    eq(res.headers.get("access-control-allow-origin"), "*");
  });

  await test("OPTIONS /api/mcp responde el preflight CORS", async () => {
    const res = await fetch(MCP_URL, { method: "OPTIONS" });
    eq(res.status, 204);
    assert(res.headers.get("access-control-allow-headers")?.toLowerCase().includes("authorization"), "sin Authorization en allow-headers");
  });

  await test("POST sin token: 401 con WWW-Authenticate → resource_metadata y scope", async () => {
    const r = await rpc(null, "initialize", {});
    eq(r.status, 401);
    const www = r.headers.get("www-authenticate") ?? "";
    assert(www.startsWith("Bearer "), www);
    assert(www.includes(`resource_metadata="${PRM_PATH}"`), www);
    assert(www.includes('scope="read write"'), www);
    eq(r.body.error.code, -32001);
  });

  await test("POST con token inválido: 401 con error=\"invalid_token\"", async () => {
    const r = await rpc("reg_nada", "initialize", {});
    eq(r.status, 401);
    assert((r.headers.get("www-authenticate") ?? "").includes('error="invalid_token"'));
  });

  await test("Protected resource metadata en la ruta con path y en la raíz", async () => {
    for (const url of [PRM_PATH, `${BASE}/.well-known/oauth-protected-resource`]) {
      const res = await fetch(url);
      eq(res.status, 200, url);
      const doc = await res.json();
      eq(doc.resource, MCP_URL);
      eq(doc.authorization_servers[0], BASE);
      assert(doc.scopes_supported.includes("write"));
    }
    const unknown = await fetch(`${BASE}/.well-known/oauth-protected-resource/otra/cosa`);
    eq(unknown.status, 404);
  });

  await test("Authorization server metadata (RFC 8414)", async () => {
    const res = await fetch(`${BASE}/.well-known/oauth-authorization-server`);
    eq(res.status, 200);
    const doc = await res.json();
    eq(doc.issuer, BASE);
    eq(doc.authorization_endpoint, `${BASE}/oauth/authorize`);
    eq(doc.token_endpoint, `${BASE}/api/oauth/token`);
    eq(doc.registration_endpoint, `${BASE}/api/oauth/register`);
    eq(doc.revocation_endpoint, `${BASE}/api/oauth/revoke`);
    assert(doc.code_challenge_methods_supported.includes("S256"));
    assert(doc.token_endpoint_auth_methods_supported.includes("none"));
    eq(doc.client_id_metadata_document_supported, true);
  });

  console.log("\nFlujo completo con el SDK oficial (registro dinámico, como Claude)");

  const provider = new MemoryProvider("http://localhost:4321/callback", {
    client_name: "E2E Claude",
    redirect_uris: ["http://localhost:4321/callback"],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  });
  let client = null;

  await test("connect sin credenciales registra el cliente y redirige a /oauth/authorize", async () => {
    const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), { authProvider: provider });
    const first = new Client({ name: "registruti-e2e", version: "1.0.0" });
    let thrown = null;
    try {
      await first.connect(transport);
    } catch (e) {
      thrown = e;
    }
    assert(thrown instanceof UnauthorizedError, `esperaba UnauthorizedError, vino: ${thrown}`);
    assert(provider.clientInfo?.client_id?.startsWith("rc_"), `no registró: ${JSON.stringify(provider.clientInfo)}`);
    eq(provider.clientInfo.client_secret, undefined, "un cliente público no lleva secret");
    assert(provider.authorizationUrl, "no redirigió a autorizar");
    const url = new URL(provider.authorizationUrl);
    eq(`${url.origin}${url.pathname}`, `${BASE}/oauth/authorize`);
    eq(url.searchParams.get("response_type"), "code");
    eq(url.searchParams.get("code_challenge_method"), "S256");
    eq(url.searchParams.get("resource"), MCP_URL);
    eq(url.searchParams.get("scope"), "read write");
    const registered = mock.db().oauth_clients;
    eq(registered.length, 1);
    eq(registered[0].name, "E2E Claude");
    eq(registered[0].secret_hash, null);
  });

  await test("el usuario autoriza, el SDK canjea el code y conecta", async () => {
    const { code, inspect } = await approve(provider.authorizationUrl);
    eq(inspect.client.name, "E2E Claude");
    eq(inspect.client.kind, "registered");
    eq(inspect.scopes.length, 2);
    const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), { authProvider: provider });
    await transport.finishAuth(code);
    assert(provider.tokensSaved?.access_token?.startsWith("reg_at_"), "sin access token");
    assert(provider.tokensSaved?.refresh_token?.startsWith("reg_rt_"), "sin refresh token");
    eq(provider.tokensSaved.token_type, "Bearer");
    eq(provider.tokensSaved.expires_in, 3600);
    eq(provider.tokensSaved.scope, "read write");
    client = new Client({ name: "registruti-e2e", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL), { authProvider: provider }));
    eq(client.getServerVersion()?.name, "registruti");
    const instructions = client.getInstructions() ?? "";
    assert(instructions.includes(`hoy es ${todayInBuenosAires()}`), `instructions sin la fecha del usuario: ${instructions}`);
    assert(instructions.includes("America/Argentina/Buenos_Aires"), instructions);
    const grants = mock.db().oauth_grants;
    eq(grants.length, 1);
    eq(grants[0].client_name, "E2E Claude");
    eq(grants[0].scope, "read write");
    eq(mock.db().oauth_codes[0].used_at != null, true, "el code no quedó marcado como usado");
  });

  await test("tools/list expone las 8 tools con annotations", async () => {
    const { tools } = await client.listTools();
    eq(tools.length, 8);
    const names = tools.map((t) => t.name).sort();
    eq(names.join(","), "create_client,create_invoice,list_clients,list_invoices,list_time_entries,log_time,report_summary,update_time_entry");
    eq(tools.find((t) => t.name === "log_time").annotations.readOnlyHint, false);
    eq(tools.find((t) => t.name === "report_summary").annotations.readOnlyHint, true);
    eq(tools.find((t) => t.name === "list_invoices").annotations.readOnlyHint, true);
    eq(tools.find((t) => t.name === "create_client").annotations.readOnlyHint, false);
    eq(tools.find((t) => t.name === "create_invoice").annotations.readOnlyHint, false);
    eq(tools.find((t) => t.name === "update_time_entry").annotations.destructiveHint, true);
  });

  await test("log_time carga 1h30 para Acme con la fecha de hoy en Buenos Aires", async () => {
    const result = await client.callTool({
      name: "log_time",
      arguments: { client: "acme", duration: "1h30", description: "Reunión e2e" },
    });
    const text = toolText(result);
    const today = todayInBuenosAires();
    assert(text.includes(`1:30 para Acme el ${today}`), text);
    const rows = mock.db().time_entries.filter((e) => e.description === "Reunión e2e");
    eq(rows.length, 1);
    eq(rows[0].duration_minutes, 90);
    eq(rows[0].entry_date, today);
    eq(rows[0].billable, true);
  });

  await test("log_time con cliente ambiguo o inexistente devuelve un error útil", async () => {
    const result = await client.callTool({ name: "log_time", arguments: { client: "nadie", duration: "1h" } });
    eq(result.isError, true);
    assert(result.content[0].text.includes("Clientes disponibles: Acme, Globex, Old Corp"), result.content[0].text);
  });

  await test("report_summary y list_time_entries usan el mes y la zona del usuario", async () => {
    const summary = JSON.parse(toolText(await client.callTool({ name: "report_summary", arguments: {} })));
    eq(summary.period.to, todayInBuenosAires());
    assert(summary.period.from.endsWith("-01"), summary.period.from);
    const acme = summary.by_client.find((c) => c.client === "Acme");
    // 120 (Kickoff) + 60 (ya facturada) + 90 (log_time de arriba)
    eq(acme.minutes, 270);
    eq(acme.billable_amount, 225);
    // Sin facturar: solo lo facturable que no está en ningún invoice.
    eq(acme.uninvoiced_minutes, 210);
    eq(acme.uninvoiced_amount, 175);
    eq(summary.totals.uninvoiced_minutes, 210);
    eq(summary.totals.uninvoiced_amount_by_currency.USD, 175);
    eq(summary.totals.billable_amount_by_currency.USD, 225);
    const entries = JSON.parse(toolText(await client.callTool({ name: "list_time_entries", arguments: { client: "Globex" } })));
    eq(entries.count, 1);
    eq(entries.entries[0].billable, false);
    assert(typeof entries.entries[0].id === "string" && entries.entries[0].id.length > 0, "las entradas no traen id");
    const acmeEntries = JSON.parse(toolText(await client.callTool({ name: "list_time_entries", arguments: { client: "Acme" } })));
    eq(acmeEntries.entries.filter((e) => e.invoiced).length, 1);
  });

  await test("report_summary conserva la tarifa y la moneda del invoice en lo ya facturado", async () => {
    const report = async () => JSON.parse(toolText(await client.callTool({ name: "report_summary", arguments: { client: "Acme" } })));
    const row = mock.db().clients.find((c) => c.name === "Acme");
    const original = { hourly_rate: row.hourly_rate, currency: row.currency };
    try {
      // 60 min facturados a USD 50 y 210 sin facturar, que van con la tarifa nueva.
      row.hourly_rate = 80;
      const raised = await report();
      eq(raised.by_client[0].uninvoiced_amount, 280);
      eq(raised.by_client[0].billable_amount, 330);
      assert(!("billable_amount_by_currency" in raised.by_client[0]), "desglose con una sola moneda");
      eq(raised.totals.billable_amount_by_currency.USD, 330);

      Object.assign(row, { hourly_rate: 1000, currency: "ARS" });
      const moved = await report();
      eq(moved.by_client[0].currency, "ARS");
      eq(moved.by_client[0].billable_amount, 3500);
      eq(moved.by_client[0].billable_amount_by_currency.USD, 50);
      eq(moved.totals.billable_amount_by_currency.USD, 50);
      eq(moved.totals.billable_amount_by_currency.ARS, 3500);
      eq(moved.totals.uninvoiced_amount_by_currency.ARS, 3500);
    } finally {
      Object.assign(row, original);
    }
  });

  await test("list_time_entries y list_invoices paginan con limit y offset", async () => {
    const call = async (name, args) => JSON.parse(toolText(await client.callTool({ name, arguments: args })));
    const all = await call("list_time_entries", { client: "Acme" });
    eq(all.has_more, false);
    assert(all.count >= 2, `se esperaban al menos 2 entradas de Acme, hay ${all.count}`);

    const first = await call("list_time_entries", { client: "Acme", limit: 1 });
    eq(first.count, 1);
    eq(first.has_more, true);
    eq(first.next_offset, 1);
    eq(first.entries[0].id, all.entries[0].id);

    // Recorrer página por página da las mismas entradas, en el mismo orden.
    const ids = [];
    let offset = 0;
    for (let i = 0; i < 20; i++) {
      const page = await call("list_time_entries", { client: "Acme", limit: 1, offset });
      ids.push(...page.entries.map((e) => e.id));
      if (!page.has_more) break;
      offset = page.next_offset;
    }
    eq(ids.join(","), all.entries.map((e) => e.id).join(","));

    const past = await call("list_time_entries", { offset: 999 });
    eq(past.count, 0);
    eq(past.has_more, false);

    const tooMany = await client.callTool({ name: "list_time_entries", arguments: { limit: 500 } });
    eq(tooMany.isError, true);
    assert(tooMany.content[0].text.includes("limit"), tooMany.content[0].text);
    const negative = await client.callTool({ name: "list_invoices", arguments: { offset: -1 } });
    eq(negative.isError, true);

    const invoices = await call("list_invoices", { limit: 1 });
    eq(invoices.count, 1);
    eq(invoices.has_more, false);
    assert(!("next_offset" in invoices), "next_offset sin más páginas");
  });

  await test("report_summary suma todas las entradas aunque superen el Max rows de PostgREST", async () => {
    const db = mock.db();
    const acme = db.clients.find((c) => c.name === "Acme");
    const globex = db.clients.find((c) => c.name === "Globex");
    const invoiceId = db.invoices[0].id;
    // 7 entradas por día durante todo 2025: más del doble del tope de 1000.
    const bulk = [];
    for (let i = 0; i < 7 * 365; i++) {
      bulk.push({
        client_id: i % 3 === 0 ? globex.id : acme.id,
        entry_date: new Date(Date.UTC(2025, 0, 1 + (i % 365))).toISOString().slice(0, 10),
        duration_minutes: 15 * (1 + (i % 4)),
        billable: i % 5 !== 0,
        // El invoice sembrado es de Acme: una entrada de Globex no puede estar ahí.
        invoice_id: i % 7 === 0 && i % 3 !== 0 ? invoiceId : null,
        description: `bulk ${i}`,
      });
    }
    const seeded = await fetch(`${mock.url}/__test/seed-entries`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: bulk }),
    });
    eq(seeded.status, 200);

    // El mock corta como PostgREST: un select sin paginar trae 1000 y nada más.
    const plain = await fetch(
      `${mock.url}/rest/v1/time_entries?select=id&user_id=eq.${USER.id}&entry_date=gte.2025-01-01&entry_date=lte.2025-12-31`,
      { headers: { apikey: SERVICE_ROLE_KEY } }
    );
    eq((await plain.json()).length, DEFAULT_MAX_ROWS, "el mock no emula Max rows");

    const sums = (rows) => ({
      minutes: rows.reduce((s, e) => s + e.duration_minutes, 0),
      billable: rows.reduce((s, e) => s + (e.billable ? e.duration_minutes : 0), 0),
      uninvoiced: rows.reduce((s, e) => s + (e.billable && e.invoice_id == null ? e.duration_minutes : 0), 0),
    });
    const money = (minutes, rate) => Math.round((minutes / 60) * rate * 100) / 100;
    const expected = {
      Acme: sums(bulk.filter((e) => e.client_id === acme.id)),
      Globex: sums(bulk.filter((e) => e.client_id === globex.id)),
    };
    const all = sums(bulk);

    const check = (summary, label) => {
      for (const [name, rate] of [["Acme", acme.hourly_rate], ["Globex", globex.hourly_rate]]) {
        const row = summary.by_client.find((c) => c.client === name);
        eq(row.minutes, expected[name].minutes, `${label}: minutos de ${name}`);
        eq(row.billable_minutes, expected[name].billable, `${label}: facturables de ${name}`);
        eq(row.uninvoiced_minutes, expected[name].uninvoiced, `${label}: sin facturar de ${name}`);
        eq(row.billable_amount, money(expected[name].billable, rate), `${label}: monto de ${name}`);
      }
      eq(summary.totals.minutes, all.minutes, `${label}: total`);
      eq(summary.totals.billable_minutes, all.billable, `${label}: total facturable`);
      eq(summary.totals.uninvoiced_minutes, all.uninvoiced, `${label}: total sin facturar`);
      eq(summary.totals.billable_amount_by_currency.USD, money(expected.Acme.billable, acme.hourly_rate), `${label}: USD`);
      eq(summary.totals.billable_amount_by_currency.ARS, money(expected.Globex.billable, globex.hourly_rate), `${label}: ARS`);
    };
    const year = { from: "2025-01-01", to: "2025-12-31" };
    const report = async (args) => JSON.parse(toolText(await client.callTool({ name: "report_summary", arguments: args })));

    check(await report(year), "Max rows 1000");
    const onlyAcme = await report({ ...year, client: "acme" });
    eq(onlyAcme.by_client.length, 1);
    eq(onlyAcme.totals.minutes, expected.Acme.minutes, "filtrado por cliente");

    // Con un Max rows menor que la página que pide el servidor, cada página
    // llega recortada: igual tiene que juntar todas las filas.
    const configured = await fetch(`${mock.url}/__test/max-rows`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ max_rows: 300 }) });
    try {
      eq(configured.status, 200, "no se configuró Max rows");
      const capped = await fetch(plain.url, { headers: { apikey: SERVICE_ROLE_KEY } });
      eq((await capped.json()).length, 300, "el mock no aplicó Max rows 300");
      check(await report(year), "Max rows 300");
    } finally {
      await fetch(`${mock.url}/__test/max-rows`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ max_rows: DEFAULT_MAX_ROWS }) });
    }
  });

  await test("list_time_entries informa el total real y pagina más allá del Max rows de PostgREST", async () => {
    const db = mock.db();
    const acme = db.clients.find((c) => c.name === "Acme");
    const globex = db.clients.find((c) => c.name === "Globex");
    // 2024 queda aparte de las entradas que cargó la prueba de report_summary
    // (2025). Varias por día, para que el orden dentro del mismo día cuente.
    const bulk = [];
    for (let i = 0; i < 1234; i++) {
      bulk.push({
        client_id: i % 3 === 0 ? globex.id : acme.id,
        entry_date: new Date(Date.UTC(2024, 0, 1 + (i % 366))).toISOString().slice(0, 10),
        duration_minutes: 15,
        description: `list ${i}`,
      });
    }
    const seeded = await fetch(`${mock.url}/__test/seed-entries`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: bulk }),
    });
    eq(seeded.status, 200);
    const inYear = mock
      .db()
      .time_entries.filter((e) => e.user_id === USER.id && e.entry_date >= "2024-01-01" && e.entry_date <= "2024-12-31");
    const total = inYear.length;
    assert(total > DEFAULT_MAX_ROWS, `se esperaban más de ${DEFAULT_MAX_ROWS} entradas en 2024, hay ${total}`);

    const year = { from: "2024-01-01", to: "2024-12-31" };
    const call = async (args) => JSON.parse(toolText(await client.callTool({ name: "list_time_entries", arguments: args })));
    const walk = async (args) => {
      const ids = [];
      let offset = 0;
      for (let i = 0; i < 100; i++) {
        const page = await call({ ...args, offset });
        eq(page.total, total, `total en offset ${offset}`);
        ids.push(...page.entries.map((e) => e.id));
        if (!page.has_more) return ids;
        eq(page.next_offset, offset + page.count, `next_offset en offset ${offset}`);
        offset = page.next_offset;
      }
      throw new Error("la paginación no terminó");
    };

    // Primera página con el tamaño por defecto: el count es de la página, el
    // total es el del rango entero.
    const first = await call(year);
    eq(first.count, 100);
    eq(first.total, total);
    eq(first.has_more, true);
    eq(first.next_offset, 100);

    const ids = await walk({ ...year, limit: 200 });
    eq(ids.length, total, "entradas recorridas");
    eq(new Set(ids).size, total, "entradas repetidas entre páginas");
    assert(inYear.every((e) => ids.includes(e.id)), "faltan entradas al recorrer las páginas");
    const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    const ordered = [...inYear].sort(
      (a, b) => cmp(a.entry_date, b.entry_date) || cmp(a.created_at, b.created_at) || cmp(a.id, b.id)
    );
    eq(ids.join(","), ordered.map((e) => e.id).join(","), "orden de las entradas (fecha, alta, id)");

    const onlyGlobex = await call({ ...year, client: "globex", limit: 1 });
    eq(onlyGlobex.total, inYear.filter((e) => e.client_id === globex.id).length, "total filtrado por cliente");

    // Con un Max rows menor que limit, PostgREST recorta la página sin aviso:
    // has_more y next_offset tienen que seguir el total, no el limit.
    await fetch(`${mock.url}/__test/max-rows`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ max_rows: 150 }) });
    try {
      const cut = await call({ ...year, limit: 200 });
      eq(cut.count, 150);
      eq(cut.total, total);
      eq(cut.has_more, true);
      eq(cut.next_offset, 150);
      eq((await walk({ ...year, limit: 200 })).join(","), ids.join(","), "mismas entradas con Max rows 150");
    } finally {
      await fetch(`${mock.url}/__test/max-rows`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ max_rows: DEFAULT_MAX_ROWS }) });
    }

    const past = await call({ ...year, offset: total + 10 });
    eq(past.count, 0);
    eq(past.total, total);
    eq(past.has_more, false);
    assert(!("next_offset" in past), "next_offset sin más páginas");
  });

  await test("update_time_entry edita duración, descripción, cliente y facturable", async () => {
    const before = mock.db().time_entries.find((e) => e.description === "Reunión e2e");
    const text = toolText(
      await client.callTool({
        name: "update_time_entry",
        arguments: { id: before.id, duration: "2h", description: "Reunión e2e (editada)", client: "globex", billable: false },
      })
    );
    assert(text.includes("2:00 para Globex"), text);
    assert(text.includes("(no facturable)"), text);
    const after = mock.db().time_entries.find((e) => e.id === before.id);
    eq(after.duration_minutes, 120);
    eq(after.description, "Reunión e2e (editada)");
    eq(after.billable, false);
    eq(after.client_id, mock.db().clients.find((c) => c.name === "Globex").id);
    eq(after.entry_date, before.entry_date, "no debía tocar la fecha");
    // Solo la fecha: lo demás queda igual.
    toolText(await client.callTool({ name: "update_time_entry", arguments: { id: before.id, date: "2026-01-10" } }));
    const moved = mock.db().time_entries.find((e) => e.id === before.id);
    eq(moved.entry_date, "2026-01-10");
    eq(moved.duration_minutes, 120);
  });

  await test("update_time_entry rechaza entradas facturadas, ids desconocidos y llamadas sin cambios", async () => {
    const invoiced = mock.db().time_entries.find((e) => e.invoice_id);
    const refused = await client.callTool({ name: "update_time_entry", arguments: { id: invoiced.id, duration: "1h" } });
    eq(refused.isError, true);
    assert(refused.content[0].text.includes("factura"), refused.content[0].text);
    eq(mock.db().time_entries.find((e) => e.id === invoiced.id).duration_minutes, 60, "modificó una entrada facturada");
    const missing = await client.callTool({ name: "update_time_entry", arguments: { id: crypto.randomUUID(), duration: "1h" } });
    eq(missing.isError, true);
    assert(missing.content[0].text.includes("No encontré"), missing.content[0].text);
    const entry = mock.db().time_entries.find((e) => e.description === "Kickoff");
    const noChange = await client.callTool({ name: "update_time_entry", arguments: { id: entry.id } });
    eq(noChange.isError, true);
    assert(noChange.content[0].text.includes("ningún cambio"), noChange.content[0].text);
    const badDuration = await client.callTool({ name: "update_time_entry", arguments: { id: entry.id, duration: "mucho" } });
    eq(badDuration.isError, true);
  });

  await test("list_invoices trae número, estado derivado y link público, y filtra por estado y cliente", async () => {
    const all = JSON.parse(toolText(await client.callTool({ name: "list_invoices", arguments: {} })));
    eq(all.count, 1);
    const inv = all.invoices[0];
    eq(inv.number, "INV-0001");
    eq(inv.client, "Acme");
    eq(inv.status, "sent");
    eq(inv.overdue, true);
    eq(inv.minutes, 60);
    eq(inv.hours, "1:00");
    eq(inv.amount, 50);
    eq(inv.currency, "USD");
    assert(inv.public_url.endsWith("/i/e2e-share-token"), inv.public_url);
    const overdue = JSON.parse(toolText(await client.callTool({ name: "list_invoices", arguments: { status: "overdue" } })));
    eq(overdue.count, 1);
    const paid = JSON.parse(toolText(await client.callTool({ name: "list_invoices", arguments: { status: "paid", client: "acme" } })));
    eq(paid.count, 0);
    const globex = JSON.parse(toolText(await client.callTool({ name: "list_invoices", arguments: { client: "Globex" } })));
    eq(globex.count, 0);
    const bad = await client.callTool({ name: "list_invoices", arguments: { status: "pagada" } });
    eq(bad.isError, true);
  });


  await test("list_clients oculta archivados salvo include_archived", async () => {
    const visible = JSON.parse(toolText(await client.callTool({ name: "list_clients", arguments: {} })));
    eq(visible.length, 2);
    const all = JSON.parse(toolText(await client.callTool({ name: "list_clients", arguments: { include_archived: true } })));
    eq(all.length, 3);
    assert(mock.db().oauth_grants[0].last_used_at, "no marcó el último uso del grant");
  });

  await test("create_client usa la moneda del perfil, valida la moneda y rechaza nombres repetidos", async () => {
    const text = toolText(await client.callTool({ name: "create_client", arguments: { name: "  Initech ", hourly_rate: 40 } }));
    assert(text.includes("Initech") && text.includes("40 ARS/h"), text);
    const row = mock.db().clients.find((c) => c.name === "Initech");
    assert(row, "no insertó el cliente");
    eq(row.user_id, USER.id);
    eq(row.hourly_rate, 40);
    eq(row.currency, "ARS", "el perfil e2e es de Argentina");
    eq(row.archived, false);
    assert(row.color?.startsWith("#"), "sin color");
    const dup = await client.callTool({ name: "create_client", arguments: { name: "initech" } });
    eq(dup.isError, true);
    assert(dup.content[0].text.includes("Ya existe"), dup.content[0].text);
    const archivedDup = await client.callTool({ name: "create_client", arguments: { name: "old corp" } });
    eq(archivedDup.isError, true);
    assert(archivedDup.content[0].text.includes("archivado"), archivedDup.content[0].text);
    const badCurrency = await client.callTool({ name: "create_client", arguments: { name: "Umbrella", currency: "XXX" } });
    eq(badCurrency.isError, true);
    const badRate = await client.callTool({ name: "create_client", arguments: { name: "Umbrella", hourly_rate: -5 } });
    eq(badRate.isError, true);
    eq(mock.db().clients.filter((c) => c.name === "Umbrella").length, 0, "insertó pese al error");
    const usd = toolText(await client.callTool({ name: "create_client", arguments: { name: "Umbrella", currency: "usd", email: "pay@umbrella.test", contact_name: "Alice" } }));
    assert(usd.includes("sin tarifa"), usd);
    const umbrella = mock.db().clients.find((c) => c.name === "Umbrella");
    eq(umbrella.currency, "USD");
    eq(umbrella.hourly_rate, 0);
    eq(umbrella.email, "pay@umbrella.test");
    eq(umbrella.contact_name, "Alice");
    // El cliente nuevo ya sirve para cargar horas.
    const logged = toolText(await client.callTool({ name: "log_time", arguments: { client: "umbrella", duration: "30m" } }));
    assert(logged.includes("0:30 para Umbrella"), logged);
  });

  await test("create_invoice muestra el resumen y crea recién con el código", async () => {
    const call = (args) => client.callTool({ name: "create_invoice", arguments: args });
    const fails = async (args, expected) => {
      const res = await call(args);
      eq(res.isError, true, `esperaba un error: ${res.content[0].text}`);
      assert(res.content[0].text.includes(expected), res.content[0].text);
    };
    const acme = mock.db().clients.find((c) => c.name === "Acme");
    // 2023 queda aparte de las entradas de las demás pruebas.
    const entries = [
      { client_id: acme.id, entry_date: "2023-03-01", duration_minutes: 90, description: "Diseño" },
      { client_id: acme.id, entry_date: "2023-03-31", duration_minutes: 45, description: "Soporte" },
      { client_id: acme.id, entry_date: "2023-03-10", duration_minutes: 60, billable: false },
      { client_id: acme.id, entry_date: "2023-04-01", duration_minutes: 60 },
      { client_id: acme.id, entry_date: "2023-03-15", duration_minutes: 60, user_id: "22222222-2222-4222-8222-222222222222" },
    ];
    await fetch(`${mock.url}/__test/seed-entries`, { method: "POST", body: JSON.stringify({ entries }) });
    const invoicesBefore = mock.db().invoices.length;
    const args = { client: "acme", from: "2023-03-01", to: "2023-03-31", due_date: "2023-04-10", notes: "  Alias: acme.pagos " };

    const preview = JSON.parse(toolText(await call(args)));
    eq(preview.created, false);
    eq(preview.minutes, 135, "solo cuenta lo facturable, propio y del período");
    eq(preview.amount, 112.5);
    eq(preview.currency, "USD");
    eq(preview.notes, "Alias: acme.pagos");
    eq(preview.entries.map((e) => e.description).join(","), "Diseño,Soporte");
    eq(mock.db().invoices.length, invoicesBefore, "el resumen no tiene que crear nada");

    await fails({ ...args, confirm: "sí" }, "no corresponde");
    await fails({ ...args, notes: "Otra", confirm: preview.confirmation_code }, "no corresponde");
    // Una hora cargada después del resumen invalida el código.
    await fetch(`${mock.url}/__test/seed-entries`, {
      method: "POST",
      body: JSON.stringify({ entries: [{ client_id: acme.id, entry_date: "2023-03-20", duration_minutes: 15 }] }),
    });
    await fails({ ...args, confirm: preview.confirmation_code }, "no corresponde");
    eq(mock.db().invoices.length, invoicesBefore);

    const second = JSON.parse(toolText(await call(args)));
    eq(second.minutes, 150);
    const done = JSON.parse(toolText(await call({ ...args, confirm: second.confirmation_code })));
    eq(done.created, true);
    eq(done.status, "draft");
    eq(done.amount, 125);
    const row = mock.db().invoices.find((i) => i.id === done.id);
    eq(row.user_id, USER.id);
    eq(row.due_date, "2023-04-10");
    eq(row.notes, "Alias: acme.pagos");
    assert(done.public_url.endsWith(`/i/${row.share_token}`), done.public_url);
    eq(mock.db().time_entries.filter((t) => t.invoice_id === done.id).length, 3);

    // 0:30 a 1.15 son 0.575: en punto flotante daba 0.57 y la base guarda 0.58.
    acme.hourly_rate = 1.15;
    await fetch(`${mock.url}/__test/seed-entries`, {
      method: "POST",
      body: JSON.stringify({ entries: [{ client_id: acme.id, entry_date: "2023-05-02", duration_minutes: 30 }] }),
    });
    eq(JSON.parse(toolText(await call({ client: "acme", from: "2023-05-01", to: "2023-05-31" }))).amount, 0.58);
    acme.hourly_rate = 50;

    // Reintentar el mismo llamado no duplica el invoice.
    await fails({ ...args, confirm: second.confirmation_code }, "no tiene horas facturables");
    await fails({ client: "umbrella" }, "no tiene tarifa");
    await fails({ client: "old corp" }, "archivado");
    await fails({ client: "acme", from: "2023-04-30", to: "2023-04-01" }, "al revés");
    await fails({ client: "acme", from: "2023-02-31", to: "2023-04-01" }, "no existe en el calendario");
    await fails({ client: "acme", notes: "x".repeat(1001) }, "hasta 1000");
    eq(mock.db().invoices.length, invoicesBefore + 1);
  });

  await test("al vencer el access token, el SDK renueva solo con el refresh token (rotativo)", async () => {
    const before = provider.tokensSaved.access_token;
    const refreshBefore = provider.tokensSaved.refresh_token;
    await fetch(`${mock.url}/__test/expire-access-tokens`, { method: "POST" });
    const result = await client.callTool({ name: "list_clients", arguments: {} });
    toolText(result);
    assert(provider.tokensSaved.access_token !== before, "no renovó el access token");
    assert(provider.tokensSaved.refresh_token !== refreshBefore, "no rotó el refresh token");
    // Dentro de la ventana de gracia el refresh viejo sigue valiendo (carrera de dos refresh).
    const graced = await tokenRequest({
      grant_type: "refresh_token",
      refresh_token: refreshBefore,
      client_id: provider.clientInfo.client_id,
    });
    eq(graced.status, 200, JSON.stringify(graced.body));
    // Los access tokens vencidos del grant se limpiaron.
    const expired = mock.db().mcp_tokens.filter((t) => t.grant_id && new Date(t.expires_at) < new Date());
    eq(expired.length, 0, "quedaron access tokens vencidos");
  });

  await test("reusar un refresh token fuera de la gracia revoca la autorización entera", async () => {
    const stolen = provider.tokensSaved.refresh_token;
    const clientId = provider.clientInfo.client_id;
    // El token actual ya se usó una vez (rotó); simulamos que fue hace mucho.
    const rotated = await tokenRequest({ grant_type: "refresh_token", refresh_token: stolen, client_id: clientId });
    eq(rotated.status, 200, JSON.stringify(rotated.body));
    provider.saveTokens(rotated.body);
    await fetch(`${mock.url}/__test/rotate-back`, { method: "POST" });
    const replay = await tokenRequest({ grant_type: "refresh_token", refresh_token: stolen, client_id: clientId });
    eq(replay.status, 400);
    eq(replay.body.error, "invalid_grant");
    assert(replay.body.error_description.includes("se revocó"), replay.body.error_description);
    eq(mock.db().oauth_grants.filter((g) => g.client_id === clientId).length, 0, "el grant tenía que desaparecer");
    const dead = await rpc(provider.tokensSaved.access_token, "ping");
    eq(dead.status, 401, "el access token vigente también tenía que morir");
  });

  await test("tras la revocación, el SDK detecta invalid_grant y vuelve a pedir autorización", async () => {
    await client.close().catch(() => {});
    const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), { authProvider: provider });
    const again = new Client({ name: "registruti-e2e", version: "1.0.0" });
    let thrown = null;
    try {
      await again.connect(transport);
    } catch (e) {
      thrown = e;
    }
    assert(thrown instanceof UnauthorizedError, `esperaba UnauthorizedError, vino: ${thrown}`);
    eq(provider.tokensSaved, undefined, "el SDK tenía que descartar los tokens inválidos");
    const { code } = await approve(provider.authorizationUrl);
    await transport.finishAuth(code);
    client = new Client({ name: "registruti-e2e", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL), { authProvider: provider }));
    toolText(await client.callTool({ name: "list_clients", arguments: {} }));
    eq(mock.db().oauth_grants.filter((g) => g.client_id === provider.clientInfo.client_id).length, 1);
  });

  await test("revocar el refresh token borra la autorización y sus tokens", async () => {
    const rt = provider.tokensSaved.refresh_token;
    const res = await fetch(`${BASE}/api/oauth/revoke`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: rt, client_id: provider.clientInfo.client_id }),
    });
    eq(res.status, 200);
    eq(mock.db().oauth_grants.length, 0);
    eq(mock.db().mcp_tokens.filter((t) => t.grant_id).length, 0);
    eq(mock.db().oauth_refresh_tokens.length, 0);
    const after = await rpc(provider.tokensSaved.access_token, "ping");
    eq(after.status, 401);
    // Revocar algo desconocido también es 200 (RFC 7009).
    const again = await fetch(`${BASE}/api/oauth/revoke`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: "reg_rt_nada" }),
    });
    eq(again.status, 200);
    await client.close();
  });

  console.log("\nCasos de borde del authorization server");

  const publicClient = (await registerClient({
    client_name: "Manual",
    redirect_uris: ["https://example.com/cb", "http://localhost/callback"],
    token_endpoint_auth_method: "none",
  })).body;

  await test("registro dinámico: respuesta RFC 7591 y validación de redirect_uris", async () => {
    assert(publicClient.client_id?.startsWith("rc_"), JSON.stringify(publicClient));
    eq(publicClient.token_endpoint_auth_method, "none");
    eq(publicClient.grant_types.join(","), "authorization_code,refresh_token");
    const bad = await registerClient({ client_name: "Mal", redirect_uris: ["http://evil.example.com/cb"] });
    eq(bad.status, 400);
    eq(bad.body.error, "invalid_redirect_uri");
    const none = await registerClient({ client_name: "Sin URIs" });
    eq(none.status, 400);
  });

  await test("registro dinámico: límite por IP y por hora (429 con Retry-After)", async () => {
    const register = (ip, i) =>
      fetch(`${BASE}/api/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": `${ip}, 10.0.0.1` },
        body: JSON.stringify({ client_name: `Spam ${i}`, redirect_uris: ["https://example.com/cb"], token_endpoint_auth_method: "none" }),
      });
    for (let i = 0; i < 20; i++) {
      const res = await register("203.0.113.9", i);
      eq(res.status, 201, `registro ${i}`);
    }
    const blocked = await register("203.0.113.9", 20);
    eq(blocked.status, 429);
    eq((await blocked.json()).error, "rate_limited");
    eq(blocked.headers.get("retry-after"), "3600");
    const other = await register("198.51.100.7", 0);
    eq(other.status, 201, "otra IP no se ve afectada");
    const spam = mock.db().oauth_clients.filter((c) => c.name.startsWith("Spam"));
    eq(spam.length, 21);
    assert(spam.every((c) => typeof c.ip_hash === "string" && c.ip_hash.length === 64), "guarda el HMAC de la IP");
    // 30 registros a la vez desde otra IP: exactamente 20 entran, el resto 429.
    const burst = await Promise.all(Array.from({ length: 30 }, (_, i) => register("203.0.113.77", 100 + i)));
    eq(burst.filter((r) => r.status === 201).length, 20, "registros concurrentes aceptados");
    eq(burst.filter((r) => r.status === 429).length, 10, "registros concurrentes rechazados");
  });

  await test("loopback: el puerto de la redirect_uri puede variar (RFC 8252)", async () => {
    const { code, verifier } = await manualAuthorize({
      clientId: publicClient.client_id,
      redirectUri: "http://localhost:51234/callback",
    });
    const tokens = await tokenRequest({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: "http://localhost:51234/callback",
      client_id: publicClient.client_id,
      resource: MCP_URL,
    });
    eq(tokens.status, 200, JSON.stringify(tokens.body));
  });

  await test("el usuario cancela: redirect con error=access_denied y state", async () => {
    const { challenge } = pkce();
    const params = {
      response_type: "code",
      client_id: publicClient.client_id,
      redirect_uri: "https://example.com/cb",
      code_challenge: challenge,
      code_challenge_method: "S256",
      state: "xyz",
    };
    const denied = await authorizeApi("deny", params);
    eq(denied.status, 200);
    const url = new URL(denied.body.redirect);
    eq(url.origin + url.pathname, "https://example.com/cb");
    eq(url.searchParams.get("error"), "access_denied");
    eq(url.searchParams.get("state"), "xyz");
  });

  await test("redirect_uri no registrada o cliente desconocido: error en pantalla, sin redirect", async () => {
    const { challenge } = pkce();
    const base = { response_type: "code", code_challenge: challenge, code_challenge_method: "S256" };
    const badUri = await authorizeApi("inspect", { ...base, client_id: publicClient.client_id, redirect_uri: "https://evil.example.com/cb" });
    eq(badUri.status, 400);
    eq(badUri.body.redirect, null);
    const badClient = await authorizeApi("inspect", { ...base, client_id: "rc_00000000000000000000000000000000", redirect_uri: "https://example.com/cb" });
    eq(badClient.status, 400);
    eq(badClient.body.redirect, null);
  });

  await test("sin PKCE o con método plain: error por redirect (RFC 6749 §4.1.2.1)", async () => {
    const noPkce = await authorizeApi("inspect", {
      response_type: "code",
      client_id: publicClient.client_id,
      redirect_uri: "https://example.com/cb",
      state: "s1",
    });
    eq(noPkce.status, 400);
    const url = new URL(noPkce.body.redirect);
    eq(url.searchParams.get("error"), "invalid_request");
    eq(url.searchParams.get("state"), "s1");
    const plain = await authorizeApi("inspect", {
      response_type: "code",
      client_id: publicClient.client_id,
      redirect_uri: "https://example.com/cb",
      code_challenge: "abc",
      code_challenge_method: "plain",
    });
    eq(plain.status, 400);
    assert(plain.body.redirect?.includes("error=invalid_request"));
  });

  await test("aprobar exige la sesión de Registruti (JWT válido)", async () => {
    const { challenge } = pkce();
    const params = {
      response_type: "code",
      client_id: publicClient.client_id,
      redirect_uri: "https://example.com/cb",
      code_challenge: challenge,
      code_challenge_method: "S256",
    };
    const noJwt = await authorizeApi("approve", params);
    eq(noJwt.status, 401);
    eq(noJwt.body.error, "login_required");
    const badJwt = await authorizeApi("approve", params, "otro-jwt");
    eq(badJwt.status, 401);
  });

  await test("PKCE incorrecto → invalid_grant; el code sigue sin usar", async () => {
    const { code } = await manualAuthorize({ clientId: publicClient.client_id, redirectUri: "https://example.com/cb" });
    const bad = await tokenRequest({
      grant_type: "authorization_code",
      code,
      code_verifier: "verificador-equivocado-verificador-equivocado-1234",
      redirect_uri: "https://example.com/cb",
      client_id: publicClient.client_id,
    });
    eq(bad.status, 400);
    eq(bad.body.error, "invalid_grant");
  });

  await test("reuso de un code → invalid_grant y se revoca lo que salió de él", async () => {
    const { code, verifier } = await manualAuthorize({ clientId: publicClient.client_id, redirectUri: "https://example.com/cb" });
    const params = {
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: "https://example.com/cb",
      client_id: publicClient.client_id,
    };
    const first = await tokenRequest(params);
    eq(first.status, 200, JSON.stringify(first.body));
    const grantsBefore = mock.db().oauth_grants.length;
    const second = await tokenRequest(params);
    eq(second.status, 400);
    eq(second.body.error, "invalid_grant");
    eq(mock.db().oauth_grants.length, grantsBefore - 1, "no revocó el grant del code reusado");
    const dead = await rpc(first.body.access_token, "ping");
    eq(dead.status, 401);
  });

  await test("code de otro cliente, resource ajeno y grant_type desconocido", async () => {
    const { code, verifier } = await manualAuthorize({ clientId: publicClient.client_id, redirectUri: "https://example.com/cb" });
    const other = (await registerClient({ client_name: "Otro", redirect_uris: ["https://example.com/cb"], token_endpoint_auth_method: "none" })).body;
    const stolen = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: "https://example.com/cb", client_id: other.client_id });
    eq(stolen.status, 400);
    eq(stolen.body.error, "invalid_grant");
    const badResource = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: "https://example.com/cb", client_id: publicClient.client_id, resource: "https://otro.example.com/mcp" });
    eq(badResource.status, 400);
    eq(badResource.body.error, "invalid_target");
    const weird = await tokenRequest({ grant_type: "password", client_id: publicClient.client_id });
    eq(weird.status, 400);
    eq(weird.body.error, "unsupported_grant_type");
  });

  await test("cliente confidencial: exige el client_secret (por body o HTTP Basic)", async () => {
    const reg = await registerClient({
      client_name: "Confidencial",
      redirect_uris: ["https://example.com/cb"],
      token_endpoint_auth_method: "client_secret_post",
    });
    eq(reg.status, 201);
    assert(reg.body.client_secret?.startsWith("rcs_"), "sin client_secret");
    const { code, verifier } = await manualAuthorize({ clientId: reg.body.client_id, redirectUri: "https://example.com/cb" });
    const base = { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: "https://example.com/cb" };
    const noSecret = await tokenRequest({ ...base, client_id: reg.body.client_id });
    eq(noSecret.status, 401);
    eq(noSecret.body.error, "invalid_client");
    const wrong = await tokenRequest({ ...base, client_id: reg.body.client_id, client_secret: "rcs_mala" });
    eq(wrong.status, 401);
    const basic = Buffer.from(`${encodeURIComponent(reg.body.client_id)}:${encodeURIComponent(reg.body.client_secret)}`).toString("base64");
    const ok = await tokenRequest(base, { authorization: `Basic ${basic}` });
    eq(ok.status, 200, JSON.stringify(ok.body));
    const refreshed = await tokenRequest({ grant_type: "refresh_token", refresh_token: ok.body.refresh_token, client_id: reg.body.client_id, client_secret: reg.body.client_secret });
    eq(refreshed.status, 200, JSON.stringify(refreshed.body));
    const refreshedNoSecret = await tokenRequest({ grant_type: "refresh_token", refresh_token: refreshed.body.refresh_token, client_id: reg.body.client_id });
    eq(refreshedNoSecret.status, 401);
  });

  await test("scope=read: la conexión no ve ni puede usar log_time", async () => {
    const { code, verifier, inspect } = await manualAuthorize({ clientId: publicClient.client_id, redirectUri: "https://example.com/cb", scope: "read" });
    eq(inspect.scopes.map((s) => s.id).join(","), "read");
    const tokens = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: "https://example.com/cb", client_id: publicClient.client_id });
    eq(tokens.status, 200, JSON.stringify(tokens.body));
    eq(tokens.body.scope, "read");
    const list = await rpc(tokens.body.access_token, "tools/list");
    eq(list.body.result.tools.length, 4);
    assert(list.body.result.tools.every((t) => t.annotations.readOnlyHint), "una tool de escritura se filtró en scope=read");
    const call = await rpc(tokens.body.access_token, "tools/call", { name: "log_time", arguments: { client: "Acme", duration: "1h" } });
    eq(call.body.result.isError, true);
    assert(call.body.result.content[0].text.includes("solo lectura"), call.body.result.content[0].text);
    const init = await rpc(tokens.body.access_token, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "x", version: "1" } });
    assert(init.body.result.instructions.includes("solo lectura"));
    // scope pedido al refrescar no puede exceder el autorizado
    const up = await tokenRequest({ grant_type: "refresh_token", refresh_token: tokens.body.refresh_token, client_id: publicClient.client_id, scope: "read write" });
    eq(up.status, 200);
    eq(up.body.scope, "read");
  });

  await test("Client ID Metadata Document: el client_id es la URL del metadata", async () => {
    const clientId = `${mock.url}/cimd/claude.json`;
    const { code, verifier, inspect } = await manualAuthorize({ clientId, redirectUri: "https://claude.ai/api/mcp/auth_callback" });
    eq(inspect.client.name, "Claude (CIMD)");
    eq(inspect.client.kind, "metadata_document");
    const tokens = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: "https://claude.ai/api/mcp/auth_callback", client_id: clientId, resource: MCP_URL });
    eq(tokens.status, 200, JSON.stringify(tokens.body));
    const ping = await rpc(tokens.body.access_token, "ping");
    eq(ping.status, 200);
    eq(mock.db().oauth_grants.at(-1).client_name, "Claude (CIMD)");
    // Una redirect_uri que el documento no lista, no pasa.
    const { challenge } = pkce();
    const bad = await authorizeApi("inspect", { response_type: "code", client_id: clientId, redirect_uri: "https://evil.example.com/cb", code_challenge: challenge, code_challenge_method: "S256" });
    eq(bad.status, 400);
    eq(bad.body.redirect, null);
    // Ni hosts privados ni IPs literales como client_id, aunque sean https.
    for (const privateId of ["https://localhost/cimd.json", "https://10.0.0.1/cimd.json", "https://[::1]/cimd.json", "https://metadata.internal/cimd.json"]) {
      const r = await authorizeApi("inspect", { response_type: "code", client_id: privateId, redirect_uri: "https://example.com/cb", code_challenge: challenge, code_challenge_method: "S256" });
      eq(r.status, 400, privateId);
      eq(r.body.redirect, null, privateId);
    }
  });

  console.log("\nToken personal de Ajustes y detalles del protocolo");

  await test("un token personal (Authorization: Bearer reg_…) sigue funcionando con acceso total", async () => {
    const token = `reg_${crypto.randomBytes(32).toString("hex")}`;
    await fetch(`${mock.url}/__test/seed-token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token_hash: sha256Hex(token), name: "Claude Desktop" }) });
    const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), { requestInit: { headers: { authorization: `Bearer ${token}` } } });
    const c = new Client({ name: "registruti-e2e-token", version: "1.0.0" });
    await c.connect(transport);
    const { tools } = await c.listTools();
    eq(tools.length, 8);
    const text = toolText(await c.callTool({ name: "log_time", arguments: { client: "Globex", duration: "45m", date: "2026-01-15", billable: false } }));
    assert(text.includes("0:45 para Globex el 2026-01-15 (no facturable)"), text);
    await c.close();
    const row = mock.db().mcp_tokens.find((t) => t.name === "Claude Desktop");
    assert(row.last_used_at, "no marcó el último uso del token");
  });

  await test("JSON-RPC: notificaciones 202, batch rechazado, método desconocido, versión de protocolo", async () => {
    const token = `reg_${crypto.randomBytes(32).toString("hex")}`;
    await fetch(`${mock.url}/__test/seed-token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token_hash: sha256Hex(token) }) });
    const notif = await rpc(token, "notifications/initialized", {}, null);
    eq(notif.status, 202);
    const pingNotif = await rpc(token, "ping", {}, null);
    eq(pingNotif.status, 202, "un ping sin id es una notificación: 202 sin body");
    const batch = await fetch(MCP_URL, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: "[]" });
    eq(batch.status, 400);
    const unknown = await rpc(token, "resources/list");
    eq(unknown.body.error.code, -32601);
    const future = await rpc(token, "initialize", { protocolVersion: "2099-01-01", capabilities: {}, clientInfo: { name: "x", version: "1" } });
    eq(future.body.result.protocolVersion, "2025-11-25");
    const old = await rpc(token, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "x", version: "1" } });
    eq(old.body.result.protocolVersion, "2025-03-26");
    eq(old.body.result.serverInfo.name, "registruti");
    eq(future.body.result.serverInfo.icons[0].src, `${BASE}/brand/mcp-icon.png`, "serverInfo anuncia el logo");
  });
}

// ---------------------------------------------------------------------------
// Ciclo de vida
// ---------------------------------------------------------------------------

async function main() {
  if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID")) || process.argv.includes("--build")) {
    console.log("Compilando la app (next build)…");
    const build = spawnSync(NEXT_BIN, ["build"], { cwd: ROOT, stdio: "inherit" });
    if (build.status !== 0) process.exit(build.status ?? 1);
  }

  const mock = await startMockSupabase({ verbose: VERBOSE });
  console.log(`Supabase de mentira en ${mock.url}`);

  const app = spawn(NEXT_BIN, ["start", "-H", "127.0.0.1", "-p", String(APP_PORT)], {
    cwd: ROOT,
    env: {
      ...process.env,
      SUPABASE_URL: mock.url,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
      MCP_BASE_URL: BASE,
      MCP_ALLOW_INSECURE_CLIENT_METADATA: "1",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: VERBOSE ? "inherit" : ["ignore", "pipe", "pipe"],
  });
  let appLog = "";
  app.stdout?.on("data", (d) => (appLog += d));
  app.stderr?.on("data", (d) => (appLog += d));

  try {
    await waitFor(MCP_URL, 90_000);
    console.log(`App en ${BASE}`);
    await runTests(mock);
  } catch (e) {
    console.error(e);
    results.push({ name: "runner", ok: false, error: e });
  } finally {
    app.kill("SIGTERM");
    await mock.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} pruebas OK`);
  if (failed.length > 0) {
    if (!VERBOSE && appLog) console.log(`\n--- últimas líneas de next start ---\n${appLog.slice(-4000)}`);
    process.exit(1);
  }
}

main();
