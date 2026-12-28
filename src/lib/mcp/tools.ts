import { createHash } from "node:crypto";
import { after } from "next/server";
import { addMoney, amountFor, summarizeByClient, type InvoiceRate, type Money } from "@/lib/billing";
import { getAdminClient } from "@/lib/supabaseAdmin";
import { captureServer } from "@/lib/analyticsServer";
import { clampDuration, formatDuration, parseDuration } from "@/lib/format";
import { countryFor, timeZoneFor } from "@/lib/countries";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { SITE_URL } from "@/lib/site";
import type { Scope } from "@/lib/mcp/config";
import {
  CLIENT_COLORS,
  CURRENCIES,
  MAX_INVOICE_NOTES,
  type Client,
  type Invoice,
  type TimeEntry,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Definiciones de las tools (cargar y editar horas, crear clientes e
// invoices, consultar).
// El `inputSchema` es JSON Schema estándar, que es lo que el cliente MCP le
// pasa al LLM para que arme los argumentos. Las `annotations` le anticipan al
// cliente qué tools solo leen (Claude las muestra distinto y pide menos
// confirmaciones).
// ---------------------------------------------------------------------------

const INVOICE_STATUS_FILTERS = ["draft", "sent", "paid", "overdue"] as const;
type InvoiceStatusFilter = (typeof INVOICE_STATUS_FILTERS)[number];

// Tamaño de página de las tools que listan. Sin tope, un año de entradas son
// miles de filas: la respuesta se come el contexto del asistente y puede pasar
// el límite de tokens que el cliente acepta por resultado. Con descripción,
// una entrada en JSON compacto ronda los 60 tokens: 200 son ~12k.
const ENTRIES_PAGE = { default: 100, max: 200 } as const;
const INVOICES_PAGE = { default: 50, max: 100 } as const;

// Cuántas entradas detalla el resumen de create_invoice. El total siempre las
// cuenta a todas; las que no entran se informan en `entries_omitted`.
const INVOICE_PREVIEW_ENTRIES = 50;

export const TOOLS = [
  {
    name: "list_clients",
    title: "Listar clientes",
    description:
      "Lista los clientes del usuario con su tarifa por hora, moneda y color. Útil para saber a qué cliente imputar horas o para obtener su id.",
    inputSchema: {
      type: "object",
      properties: {
        include_archived: {
          type: "boolean",
          description: "Si es true, incluye también los clientes archivados. Por defecto false.",
        },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "create_client",
    title: "Crear cliente",
    description:
      "Crea un cliente nuevo. Solo el nombre es obligatorio: si no se indican, la tarifa queda en 0 y la moneda sale del país del perfil. Antes de usarla revisá list_clients: si ya existe uno con ese nombre, la tool lo rechaza. El plan gratis tiene un máximo de clientes activos; si se alcanza, la tool lo avisa.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Nombre del cliente." },
        hourly_rate: { type: "number", description: "Tarifa por hora (opcional, por defecto 0)." },
        currency: {
          type: "string",
          enum: [...CURRENCIES],
          description: "Moneda de la tarifa (opcional). Por defecto la del país del perfil.",
        },
        contact_name: { type: "string", description: "Nombre de la persona de contacto (opcional)." },
        email: { type: "string", description: "Email del cliente (opcional)." },
      },
      required: ["name"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "log_time",
    title: "Cargar horas",
    description:
      "Registra una entrada de tiempo para un cliente. La duración acepta formato libre: '1:30', '1.5', '90m', '2h'. Se redondea al múltiplo de 15 minutos más cercano (mínimo 0:15, máximo 8:00).",
    inputSchema: {
      type: "object",
      properties: {
        client: {
          type: "string",
          description: "Nombre del cliente (no distingue mayúsculas) o su id.",
        },
        duration: {
          type: "string",
          description: "Duración: '1:30', '1.5' (horas), '90m', '2h'.",
        },
        date: {
          type: "string",
          description: "Fecha en formato YYYY-MM-DD. Por defecto hoy, en la zona horaria del usuario.",
        },
        description: {
          type: "string",
          description: "Descripción de la tarea (opcional).",
        },
        billable: {
          type: "boolean",
          description: "Si la entrada es facturable. Por defecto true.",
        },
      },
      required: ["client", "duration"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "update_time_entry",
    title: "Editar una entrada de tiempo",
    description:
      "Modifica una entrada de tiempo existente: cliente, duración, fecha, descripción o si es facturable. Solo se tocan los campos que se mandan. El id sale de list_time_entries. Las entradas que ya están en una factura no se pueden editar.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Id de la entrada (lo devuelve list_time_entries)." },
        client: { type: "string", description: "Nuevo cliente: nombre (no distingue mayúsculas) o id." },
        duration: { type: "string", description: "Nueva duración: '1:30', '1.5' (horas), '90m', '2h'." },
        date: { type: "string", description: "Nueva fecha en formato YYYY-MM-DD." },
        description: { type: "string", description: "Nueva descripción. Un string vacío la borra." },
        billable: { type: "boolean", description: "Si la entrada es facturable." },
      },
      required: ["id"],
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "list_time_entries",
    title: "Ver entradas de tiempo",
    description:
      `Lista las entradas de tiempo en un rango de fechas, de la más vieja a la más nueva, opcionalmente filtradas por cliente. Por defecto los últimos 30 días. Cada entrada trae su id (para update_time_entry) y si ya fue facturada. Devuelve hasta ${ENTRIES_PAGE.default} entradas por llamada (máximo ${ENTRIES_PAGE.max} con limit); total es la cantidad de entradas que cumplen el filtro y, si has_more es true, pedí la página siguiente con offset igual a next_offset. Para totales de horas y montos usá report_summary.`,
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "Fecha desde (YYYY-MM-DD). Por defecto hace 30 días." },
        to: { type: "string", description: "Fecha hasta (YYYY-MM-DD). Por defecto hoy." },
        client: { type: "string", description: "Nombre o id del cliente para filtrar (opcional)." },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: ENTRIES_PAGE.max,
          description: `Cuántas entradas devolver (1 a ${ENTRIES_PAGE.max}). Por defecto ${ENTRIES_PAGE.default}.`,
        },
        offset: {
          type: "integer",
          minimum: 0,
          description: "Cuántas entradas saltear, para paginar: usá el next_offset de la respuesta anterior. Por defecto 0.",
        },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "report_summary",
    title: "Resumen de horas y montos",
    description:
      "Resumen de horas y montos facturables por cliente en un rango de fechas (como la pantalla de Reportes). Por defecto el mes actual. Separa además lo facturable que todavía no entró en ninguna factura (uninvoiced). Lo ya facturado se calcula con la tarifa y la moneda de su factura; el resto, con las actuales del cliente. Sirve para responder 'cómo voy', 'cuántas horas llevo', 'cuánto tengo para facturar', etc.",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "Fecha desde (YYYY-MM-DD). Por defecto el 1° del mes actual." },
        to: { type: "string", description: "Fecha hasta (YYYY-MM-DD). Por defecto hoy." },
        client: { type: "string", description: "Nombre o id del cliente para filtrar (opcional)." },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "list_invoices",
    title: "Ver facturas",
    description:
      `Lista las facturas (invoices) del usuario, de la más reciente a la más vieja: número, cliente, período, estado, total y link público para compartir. Se puede filtrar por cliente o por estado; 'overdue' son las enviadas cuyo vencimiento ya pasó. Devuelve hasta ${INVOICES_PAGE.default} facturas por llamada (máximo ${INVOICES_PAGE.max} con limit); si has_more es true, pedí la página siguiente con offset igual a next_offset.`,
    inputSchema: {
      type: "object",
      properties: {
        client: { type: "string", description: "Nombre o id del cliente para filtrar (opcional)." },
        status: {
          type: "string",
          enum: [...INVOICE_STATUS_FILTERS],
          description: "Filtrar por estado (opcional): draft, sent, paid u overdue.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: INVOICES_PAGE.max,
          description: `Cuántas facturas devolver (1 a ${INVOICES_PAGE.max}). Por defecto ${INVOICES_PAGE.default}.`,
        },
        offset: {
          type: "integer",
          minimum: 0,
          description: "Cuántas facturas saltear, para paginar: usá el next_offset de la respuesta anterior. Por defecto 0.",
        },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "create_invoice",
    title: "Crear invoice",
    description:
      "Crea un invoice con las horas facturables de un cliente que todavía no están en ninguno, en un período. Va en dos pasos. Primero llamala sin confirm: no crea nada y devuelve el resumen (cliente, período, horas, tarifa, total) y un confirmation_code. Mostrale el resumen al usuario y, cuando lo apruebe, volvé a llamarla con los mismos datos y confirm igual a ese código. Si algo cambió en el medio no se crea y hay que pedir otro resumen. El invoice queda en borrador, con número y link público. Es un documento comercial: no tiene validez fiscal ni reemplaza la factura electrónica.",
    inputSchema: {
      type: "object",
      properties: {
        client: { type: "string", description: "Nombre del cliente (no distingue mayúsculas) o su id." },
        from: {
          type: "string",
          description: "Inicio del período (YYYY-MM-DD). Por defecto el 1° del mes actual.",
        },
        to: {
          type: "string",
          description: "Fin del período (YYYY-MM-DD). Por defecto el último día del mes actual.",
        },
        due_date: { type: "string", description: "Vencimiento (YYYY-MM-DD, opcional)." },
        notes: {
          type: "string",
          maxLength: MAX_INVOICE_NOTES,
          description: `Notas que se ven en el invoice, por ejemplo los datos de pago (opcional, hasta ${MAX_INVOICE_NOTES} caracteres).`,
        },
        confirm: {
          type: "string",
          description:
            "El confirmation_code del resumen. Mandalo solo después de que el usuario haya aprobado ese resumen.",
        },
      },
      required: ["client"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
] as const;

export type ToolName = (typeof TOOLS)[number]["name"];

const TOOL_SCOPE: Record<ToolName, Scope> = {
  list_clients: "read",
  create_client: "write",
  log_time: "write",
  update_time_entry: "write",
  list_time_entries: "read",
  report_summary: "read",
  list_invoices: "read",
  create_invoice: "write",
};

/** Las tools que puede ver y usar una conexión con estos scopes. */
export function toolsFor(scopes: Scope[]) {
  return TOOLS.filter((t) => scopes.includes(TOOL_SCOPE[t.name]));
}

// ---------------------------------------------------------------------------
// Contexto del usuario: zona horaria, "hoy" y moneda por defecto
// ---------------------------------------------------------------------------

const DEFAULT_TIME_ZONE = "America/Argentina/Buenos_Aires";
const DEFAULT_CURRENCY = "USD";

export interface UserContext {
  timeZone: string;
  /** Fecha de hoy (YYYY-MM-DD) en la zona horaria del usuario. */
  today: string;
  /** Moneda del país del perfil; es la que usa un cliente nuevo sin moneda. */
  currency: string;
}

/**
 * "Hoy" depende de dónde está el usuario: a las 22:00 de Buenos Aires ya es
 * mañana en UTC, y cargar "2 horas de hoy" con la fecha UTC las mandaba al
 * día siguiente. La zona sale del país del perfil (Ajustes); sin perfil, la de
 * Buenos Aires, igual que el locale por defecto de la app. La moneda por
 * defecto sale del mismo país, como en el alta rápida de clientes del tracker.
 */
export async function userContext(userId: string): Promise<UserContext> {
  let timeZone = DEFAULT_TIME_ZONE;
  let currency = DEFAULT_CURRENCY;
  try {
    const { data } = await getAdminClient()
      .from("profiles")
      .select("country")
      .eq("user_id", userId)
      .maybeSingle();
    timeZone = timeZoneFor(data?.country ?? null);
    currency = countryFor(data?.country ?? null)?.currency ?? DEFAULT_CURRENCY;
  } catch {
    /* sin perfil o tabla: zona y moneda por defecto */
  }
  return { timeZone, today: todayISO(timeZone), currency };
}

function localDateParts(timeZone: string, at = new Date()): { y: number; m: number; d: number } {
  const options: Intl.DateTimeFormatOptions = { year: "numeric", month: "2-digit", day: "2-digit" };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", { ...options, timeZone }).formatToParts(at);
  } catch {
    parts = new Intl.DateTimeFormat("en-US", { ...options, timeZone: DEFAULT_TIME_ZONE }).formatToParts(at);
  }
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

function isoDate(y: number, m: number, d: number): string {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}

function todayISO(timeZone: string): string {
  const { y, m, d } = localDateParts(timeZone);
  return isoDate(y, m, d);
}

function daysAgoISO(n: number, timeZone: string): string {
  const { y, m, d } = localDateParts(timeZone);
  return isoDate(y, m, d - n);
}

function monthStartISO(timeZone: string): string {
  const { y, m } = localDateParts(timeZone);
  return isoDate(y, m, 1);
}

function monthEndISO(timeZone: string): string {
  const { y, m } = localDateParts(timeZone);
  return isoDate(y, m + 1, 0);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(s: string, label: string): string {
  if (!ISO_DATE.test(s)) throw new Error(`La fecha ${label} debe tener formato YYYY-MM-DD (recibí "${s}").`);
  const [y, m, d] = s.split("-").map(Number);
  if (isoDate(y, m, d) !== s) throw new Error(`La fecha ${label} no existe en el calendario (recibí "${s}").`);
  return s;
}

const MAX_RANGE_DAYS = 366;

// Evita que el LLM pida rangos gigantes (varios años) que traerían y
// serializarían miles de filas en la respuesta de la tool.
function assertRange(from: string, to: string): void {
  const span = new Date(to).getTime() - new Date(from).getTime();
  if (span > MAX_RANGE_DAYS * 24 * 60 * 60 * 1000) {
    throw new Error("El rango de fechas es demasiado amplio (máximo ~1 año). Acotalo.");
  }
}

/** Un argumento opcional de texto: trim, y null si no vino o vino vacío. */
function optionalText(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s ? s : null;
}

function parseDurationArg(raw: string): number {
  const parsed = parseDuration(raw);
  if (parsed == null) {
    throw new Error(`No entendí la duración "${raw}". Probá con '1:30', '1.5', '90m' o '2h'.`);
  }
  return clampDuration(parsed);
}

/** Un argumento entero opcional dentro de [min, max]; si no vino, `fallback`. */
function intArg(value: unknown, label: string, fallback: number, min: number, max?: number): number {
  if (value == null || value === "") return fallback;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isInteger(n) || n < min || (max != null && n > max)) {
    const range = max != null ? `entre ${min} y ${max}` : `mayor o igual a ${min}`;
    throw new Error(`${label} tiene que ser un número entero ${range} (recibí "${String(value)}").`);
  }
  return n;
}

function pageArgs(args: Record<string, unknown>, page: { default: number; max: number }) {
  return {
    limit: intArg(args.limit, "limit", page.default, 1, page.max),
    offset: intArg(args.offset, "offset", 0, 0),
  };
}

/**
 * Corta la página. La query pide `limit + 1` filas (`.range(offset, offset +
 * limit)`): si vuelve la de más, hay otra página. Así no hace falta un
 * `count: "exact"`, que cuesta un COUNT(*) por llamada y, con un offset más
 * allá del final, hace que PostgREST responda 416 en vez de una lista vacía.
 */
function paginate<T>(rows: T[], offset: number, limit: number) {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    page,
    meta: { offset, count: page.length, has_more: hasMore, ...(hasMore ? { next_offset: offset + limit } : {}) },
  };
}

async function fetchClients(userId: string): Promise<Client[]> {
  const admin = getAdminClient();
  const { data, error } = await admin
    .from("clients")
    .select("*")
    .eq("user_id", userId)
    .order("name");
  if (error) throw new Error(`No pude leer los clientes: ${error.message}`);
  return (data ?? []) as Client[];
}

/** Resuelve un cliente por id exacto o por nombre (exacto, luego parcial). */
function resolveClient(clients: Client[], ref: string): Client {
  const needle = ref.trim().toLowerCase();
  const byId = clients.find((c) => c.id === ref.trim());
  if (byId) return byId;
  const byName = clients.find((c) => c.name.toLowerCase() === needle);
  if (byName) return byName;
  const partial = clients.filter((c) => c.name.toLowerCase().includes(needle));
  if (partial.length === 1) return partial[0];
  if (partial.length > 1) {
    throw new Error(
      `"${ref}" coincide con varios clientes: ${partial.map((c) => c.name).join(", ")}. Especificá mejor.`
    );
  }
  const names = clients.map((c) => c.name).join(", ") || "(no tenés clientes cargados)";
  throw new Error(`No encontré el cliente "${ref}". Clientes disponibles: ${names}.`);
}

/** Texto con el que se confirma una entrada (la cargada o la editada). */
function describeEntry(
  entry: Pick<TimeEntry, "duration_minutes" | "entry_date" | "billable" | "description">,
  clientName: string
): string {
  const flags = entry.billable ? "" : " (no facturable)";
  const desc = entry.description ? `: ${entry.description}` : "";
  return `${formatDuration(entry.duration_minutes)} para ${clientName} el ${entry.entry_date}${flags}${desc}`;
}

// PostHog va después de responder: su latencia no tiene por qué sumarse a la
// tool. Fuera de una request (no debería pasar) `after` tira, y entonces se
// manda sin esperar.
function captureAfter(userId: string, event: Parameters<typeof captureServer>[1], props: Record<string, unknown>) {
  const send = () => captureServer(userId, event, props);
  try {
    after(send);
  } catch {
    void send();
  }
}

// ---------------------------------------------------------------------------
// Ejecución
// ---------------------------------------------------------------------------

export interface ToolAccess {
  userId: string;
  scopes: Scope[];
}

export async function callTool(
  access: ToolAccess,
  name: string,
  args: Record<string, unknown>
): Promise<string> {
  if (!(name in TOOL_SCOPE)) throw new Error(`Herramienta desconocida: ${name}`);
  const needed = TOOL_SCOPE[name as ToolName];
  if (!access.scopes.includes(needed)) {
    throw new Error(
      needed === "write"
        ? "Esta conexión a Registruti es de solo lectura y no puede cargar ni modificar datos. Desconectá la app y volvé a conectarla autorizando el permiso de escritura."
        : "Esta conexión a Registruti no tiene permiso de lectura. Desconectá la app y volvé a conectarla."
    );
  }

  switch (name as ToolName) {
    case "list_clients":
      return listClients(access.userId, args);
    case "create_client":
      return createClient(access.userId, args);
    case "log_time":
      return logTime(access.userId, args);
    case "update_time_entry":
      return updateTimeEntry(access.userId, args);
    case "list_time_entries":
      return listTimeEntries(access.userId, args);
    case "report_summary":
      return reportSummary(access.userId, args);
    case "list_invoices":
      return listInvoices(access.userId, args);
    case "create_invoice":
      return createInvoice(access.userId, args);
  }
}

async function listClients(userId: string, args: Record<string, unknown>): Promise<string> {
  const includeArchived = args.include_archived === true;
  const clients = (await fetchClients(userId)).filter((c) => includeArchived || !c.archived);
  const rows = clients.map((c) => ({
    id: c.id,
    name: c.name,
    hourly_rate: c.hourly_rate,
    currency: c.currency,
    color: c.color,
    archived: c.archived,
  }));
  return JSON.stringify(rows);
}

async function createClient(userId: string, args: Record<string, unknown>): Promise<string> {
  const name = optionalText(args.name);
  if (!name) throw new Error("El cliente necesita un nombre.");

  // Mismo nombre (sin distinguir mayúsculas) = mismo cliente: el modelo suele
  // reintentar con otra capitalización en vez de buscar el que ya existe.
  const clients = await fetchClients(userId);
  const existing = clients.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    throw new Error(
      existing.archived
        ? `Ya existe un cliente archivado llamado "${existing.name}". Desarchivalo desde Clientes en la app en vez de crear otro.`
        : `Ya existe un cliente llamado "${existing.name}" (id ${existing.id}). Usalo en vez de crear otro.`
    );
  }

  let hourlyRate = 0;
  if (args.hourly_rate != null && args.hourly_rate !== "") {
    hourlyRate = Number(args.hourly_rate);
    if (!Number.isFinite(hourlyRate) || hourlyRate < 0) {
      throw new Error(`La tarifa por hora debe ser un número mayor o igual a 0 (recibí "${args.hourly_rate}").`);
    }
  }

  let currency = optionalText(args.currency)?.toUpperCase() ?? null;
  if (currency && !(CURRENCIES as readonly string[]).includes(currency)) {
    throw new Error(`La moneda "${args.currency}" no está soportada. Opciones: ${CURRENCIES.join(", ")}.`);
  }
  if (!currency) currency = (await userContext(userId)).currency;

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("clients")
    .insert({
      user_id: userId,
      name,
      contact_name: optionalText(args.contact_name),
      email: optionalText(args.email),
      hourly_rate: hourlyRate,
      currency,
      color: CLIENT_COLORS[Math.floor(Math.random() * CLIENT_COLORS.length)],
      archived: false,
    })
    .select()
    .single();
  if (error || !data) {
    // El límite del plan gratis lo aplica un trigger de la base (ver la
    // migración 20260721000006_pricing_limits.sql), también con la service role.
    if (error?.message.includes("plan_limit_clients")) {
      throw new Error(
        "Llegaste al máximo de clientes activos del plan gratis. Archivá un cliente desde la app o desbloqueá el lifetime access en Ajustes."
      );
    }
    throw new Error(`No pude crear el cliente: ${error?.message ?? "sin respuesta de la base"}.`);
  }
  const client = data as Client;

  captureAfter(userId, "client_created", { source: "mcp", currency, has_rate: hourlyRate > 0 });

  const rate =
    hourlyRate > 0
      ? ` con tarifa ${hourlyRate} ${currency}/h`
      : ` sin tarifa todavía (moneda ${currency}; la podés cargar después)`;
  return `✓ Creé el cliente ${client.name}${rate}. Id: ${client.id}.`;
}

async function logTime(userId: string, args: Record<string, unknown>): Promise<string> {
  const clientRef = String(args.client ?? "").trim();
  const durationRaw = String(args.duration ?? "").trim();
  if (!clientRef) throw new Error("Falta el cliente.");
  if (!durationRaw) throw new Error("Falta la duración.");

  const minutes = parseDurationArg(durationRaw);

  const date = args.date
    ? validDate(String(args.date), "de la entrada")
    : (await userContext(userId)).today;
  const billable = args.billable !== false;
  const description = args.description != null ? String(args.description) : "";

  const clients = await fetchClients(userId);
  const client = resolveClient(clients, clientRef);

  const admin = getAdminClient();
  const { error } = await admin.from("time_entries").insert({
    user_id: userId,
    client_id: client.id,
    entry_date: date,
    duration_minutes: minutes,
    description,
    billable,
    // `time_entry_created` lo emite la base con este `source` (trigger
    // emit_analytics_event), igual que para las entradas de la web.
    source: "mcp",
  });
  if (error) throw new Error(`No pude registrar la entrada: ${error.message}`);

  return `✓ Registré ${describeEntry({ duration_minutes: minutes, entry_date: date, billable, description }, client.name)}.`;
}

async function updateTimeEntry(userId: string, args: Record<string, unknown>): Promise<string> {
  const id = optionalText(args.id);
  if (!id) throw new Error("Falta el id de la entrada (lo devuelve list_time_entries).");

  const admin = getAdminClient();
  const { data: found, error: readError } = await admin
    .from("time_entries")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) throw new Error(`No pude leer la entrada: ${readError.message}`);
  if (!found) throw new Error(`No encontré ninguna entrada con id "${id}". Buscala con list_time_entries.`);
  const entry = found as TimeEntry;

  // Mismo criterio que el tracker: una entrada facturada ya forma parte del
  // total de un invoice y no se edita (ni se borra) suelta.
  if (entry.invoice_id) {
    throw new Error(
      "Esa entrada ya está en una factura y no se puede editar. Para corregirla hay que borrar la factura desde la app y volver a generarla."
    );
  }

  const patch: Partial<Pick<TimeEntry, "client_id" | "entry_date" | "duration_minutes" | "description" | "billable">> =
    {};
  const clients = await fetchClients(userId);

  const clientRef = optionalText(args.client);
  if (clientRef) patch.client_id = resolveClient(clients, clientRef).id;

  const durationRaw = optionalText(args.duration);
  if (durationRaw) patch.duration_minutes = parseDurationArg(durationRaw);

  if (args.date != null && args.date !== "") patch.entry_date = validDate(String(args.date), "de la entrada");
  if (args.description != null) patch.description = String(args.description);
  if (typeof args.billable === "boolean") patch.billable = args.billable;

  if (Object.keys(patch).length === 0) {
    throw new Error("No indicaste ningún cambio. Podés modificar cliente, duración, fecha, descripción o facturable.");
  }

  // El chequeo de arriba se hizo sobre una lectura previa: si entre medio la
  // entrada entró en una factura (o se borró), el UPDATE no tiene que tocarla.
  // Por eso el filtro de invoice_id va también acá, y se pide la fila
  // actualizada para saber si hubo alguna.
  const { data: updatedRows, error } = await admin
    .from("time_entries")
    .update(patch)
    .eq("id", id)
    .eq("user_id", userId)
    .is("invoice_id", null)
    .select("id");
  if (error) throw new Error(`No pude actualizar la entrada: ${error.message}`);
  if (!updatedRows || updatedRows.length === 0) {
    throw new Error(
      "La entrada cambió mientras tanto (se facturó o se borró) y no se editó. Volvé a buscarla con list_time_entries."
    );
  }

  const updated = { ...entry, ...patch };
  const clientName = clients.find((c) => c.id === updated.client_id)?.name ?? "Cliente eliminado";
  return `✓ Actualicé la entrada: ${describeEntry(updated, clientName)}.`;
}

async function listTimeEntries(userId: string, args: Record<string, unknown>): Promise<string> {
  const ctx = args.from && args.to ? null : await userContext(userId);
  const from = args.from ? validDate(String(args.from), "desde") : daysAgoISO(30, ctx!.timeZone);
  const to = args.to ? validDate(String(args.to), "hasta") : ctx!.today;
  assertRange(from, to);
  const { limit, offset } = pageArgs(args, ENTRIES_PAGE);

  const clients = await fetchClients(userId);
  const clientById = new Map(clients.map((c) => [c.id, c]));

  const clientId = args.client ? resolveClient(clients, String(args.client)).id : null;

  const admin = getAdminClient();
  const filtered = (columns: string, options?: { count: "exact"; head: true }) => {
    const query = admin
      .from("time_entries")
      .select(columns, options)
      .eq("user_id", userId)
      .gte("entry_date", from)
      .lte("entry_date", to);
    return clientId ? query.eq("client_id", clientId) : query;
  };

  // El total sale de un HEAD aparte: con count en la misma query, un offset
  // más allá del final hace que PostgREST responda 416 en vez de una lista
  // vacía. Orden total (fecha, alta, id) para que las páginas no se pisen ni
  // salteen entradas del mismo día.
  const [countRes, pageRes] = await Promise.all([
    filtered("id", { count: "exact", head: true }),
    filtered("*")
      .order("entry_date", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + limit - 1),
  ]);
  const error = countRes.error ?? pageRes.error;
  if (error) throw new Error(`No pude leer las entradas: ${error.message}`);

  const entries = (pageRes.data ?? []) as unknown as TimeEntry[];
  const total = countRes.count ?? offset + entries.length;
  // has_more sale del total y no de si la página vino llena: si el "Max rows"
  // de PostgREST fuera menor que limit, la página llega recortada sin aviso.
  // Por lo mismo, next_offset avanza por lo que llegó y no por limit.
  const nextOffset = offset + entries.length;
  const hasMore = entries.length > 0 && nextOffset < total;
  const meta = { offset, count: entries.length, total, has_more: hasMore, ...(hasMore ? { next_offset: nextOffset } : {}) };
  const rows = entries.map((e) => ({
    id: e.id,
    date: e.entry_date,
    client: clientById.get(e.client_id)?.name ?? "Cliente eliminado",
    duration: formatDuration(e.duration_minutes),
    minutes: e.duration_minutes,
    description: e.description,
    billable: e.billable,
    invoiced: e.invoice_id != null,
  }));

  return JSON.stringify({ from, to, ...meta, entries: rows });
}

async function reportSummary(userId: string, args: Record<string, unknown>): Promise<string> {
  const ctx = args.from && args.to ? null : await userContext(userId);
  const from = args.from ? validDate(String(args.from), "desde") : monthStartISO(ctx!.timeZone);
  const to = args.to ? validDate(String(args.to), "hasta") : ctx!.today;
  assertRange(from, to);

  const clients = await fetchClients(userId);
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const clientId = args.client ? resolveClient(clients, String(args.client)).id : null;

  // Un año puede tener miles de entradas y PostgREST corta cada respuesta en
  // "Max rows": sin paginar, los totales saldrían bajos sin ningún aviso.
  type Row = Pick<TimeEntry, "client_id" | "duration_minutes" | "billable" | "invoice_id">;
  const admin = getAdminClient();
  const { data: entries, error } = await fetchAllRows<Row>((first, last) => {
    let query = admin
      .from("time_entries")
      .select("client_id, duration_minutes, billable, invoice_id", { count: "exact" })
      .eq("user_id", userId)
      .gte("entry_date", from)
      .lte("entry_date", to);
    if (clientId) query = query.eq("client_id", clientId);
    return query.order("id").range(first, last);
  });
  if (error) throw new Error(`No pude leer las entradas: ${error.message}`);

  // Las horas ya facturadas valen lo que dice su invoice, no la tarifa de hoy.
  let invoiceRates = new Map<string, InvoiceRate>();
  if (entries.some((e) => e.invoice_id != null)) {
    const { data: invoices, error: invoicesError } = await fetchAllRows<InvoiceRate>((first, last) => {
      let query = admin
        .from("invoices")
        .select("id, hourly_rate, currency", { count: "exact" })
        .eq("user_id", userId);
      if (clientId) query = query.eq("client_id", clientId);
      return query.order("id").range(first, last);
    });
    if (invoicesError) throw new Error(`No pude leer las facturas: ${invoicesError.message}`);
    invoiceRates = new Map(invoices.map((i) => [i.id, i]));
  }

  // "Sin facturar" = facturable y todavía fuera de cualquier invoice: es lo
  // que se puede facturar hoy, que es la pregunta previa a crear una factura.
  const billing = [...summarizeByClient(entries, clientById, invoiceRates).entries()].sort(
    ([, x], [, y]) => y.minutes - x.minutes
  );

  const perClient = billing.map(([clientId, b]) => {
    const client = clientById.get(clientId);
    // Si el cliente cambió de moneda, lo facturado antes quedó en la anterior:
    // billable_amount va en la actual y el desglose completo, aparte.
    const mixed = !!client && Object.keys(b.billable).some((c) => c !== client.currency);
    return {
      client: client?.name ?? "Cliente eliminado",
      currency: client?.currency ?? null,
      hours: formatDuration(b.minutes),
      minutes: b.minutes,
      billable_hours: formatDuration(b.billableMinutes),
      billable_minutes: b.billableMinutes,
      billable_amount: client ? (b.billable[client.currency] ?? 0) : null,
      ...(mixed ? { billable_amount_by_currency: b.billable } : {}),
      uninvoiced_hours: formatDuration(b.uninvoicedMinutes),
      uninvoiced_minutes: b.uninvoicedMinutes,
      uninvoiced_amount: client ? (b.uninvoiced[client.currency] ?? 0) : null,
    };
  });

  const totalMinutes = entries.reduce((s, e) => s + e.duration_minutes, 0);
  const totalBillableMinutes = entries.reduce((s, e) => s + (e.billable ? e.duration_minutes : 0), 0);
  const totalUninvoicedMinutes = entries.reduce(
    (s, e) => s + (e.billable && e.invoice_id == null ? e.duration_minutes : 0),
    0
  );

  const billableTotal: Money = {};
  const uninvoicedTotal: Money = {};
  for (const [clientId, b] of billing) {
    // La moneda del cliente aparece siempre, aunque no tenga nada facturable.
    const currency = clientById.get(clientId)?.currency;
    for (const [total, money] of [
      [billableTotal, b.billable],
      [uninvoicedTotal, b.uninvoiced],
    ]) {
      if (currency) addMoney(total, currency, 0);
      for (const [code, value] of Object.entries(money)) addMoney(total, code, value);
    }
  }

  return JSON.stringify(
    {
      period: { from, to },
      by_client: perClient,
      totals: {
        hours: formatDuration(totalMinutes),
        minutes: totalMinutes,
        billable_hours: formatDuration(totalBillableMinutes),
        billable_minutes: totalBillableMinutes,
        billable_amount_by_currency: billableTotal,
        uninvoiced_hours: formatDuration(totalUninvoicedMinutes),
        uninvoiced_minutes: totalUninvoicedMinutes,
        uninvoiced_amount_by_currency: uninvoicedTotal,
      },
    });
}

async function listInvoices(userId: string, args: Record<string, unknown>): Promise<string> {
  const statusRaw = optionalText(args.status)?.toLowerCase() ?? null;
  if (statusRaw && !(INVOICE_STATUS_FILTERS as readonly string[]).includes(statusRaw)) {
    throw new Error(`El estado "${args.status}" no existe. Opciones: ${INVOICE_STATUS_FILTERS.join(", ")}.`);
  }
  const status = statusRaw as InvoiceStatusFilter | null;
  const { limit, offset } = pageArgs(args, INVOICES_PAGE);

  const [ctx, clients] = await Promise.all([userContext(userId), fetchClients(userId)]);
  const clientById = new Map(clients.map((c) => [c.id, c]));

  const admin = getAdminClient();
  let query = admin.from("invoices").select("*").eq("user_id", userId);

  if (args.client) {
    const client = resolveClient(clients, String(args.client));
    query = query.eq("client_id", client.id);
  }
  // "Vencido" no se persiste: es un invoice enviado cuyo vencimiento ya pasó
  // (mismo criterio que src/lib/invoiceStatus.ts, pero con el "hoy" del
  // usuario). Se filtra en la query y no después, para que la paginación
  // cuente solo las vencidas. `lt` ya deja afuera las que no tienen vencimiento.
  if (status === "overdue") query = query.eq("status", "sent").lt("due_date", ctx.today);
  else if (status) query = query.eq("status", status);

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit);
  if (error) throw new Error(`No pude leer las facturas: ${error.message}`);

  const isOverdue = (inv: Invoice) => inv.status === "sent" && !!inv.due_date && inv.due_date < ctx.today;
  const { page: invoices, meta } = paginate((data ?? []) as Invoice[], offset, limit);

  const rows = invoices.map((inv) => ({
    id: inv.id,
    number: inv.invoice_number,
    client: clientById.get(inv.client_id)?.name ?? "Cliente eliminado",
    status: inv.status,
    overdue: isOverdue(inv),
    period: { from: inv.period_start, to: inv.period_end },
    issue_date: inv.issue_date,
    due_date: inv.due_date,
    hours: formatDuration(inv.total_minutes),
    minutes: inv.total_minutes,
    amount: inv.total_amount,
    currency: inv.currency,
    public_url: `${SITE_URL}/i/${inv.share_token}`,
  }));

  return JSON.stringify({ ...meta, invoices: rows });
}

/** Los errores de la función SQL que el usuario puede resolver. */
function invoiceError(message: string, client: Client): string {
  if (message.includes("invoice_entries_changed") || message.includes("invoice_no_entries")) {
    return "Las horas del período cambiaron y no se creó el invoice. Pedí un resumen nuevo (sin confirm) y volvé a confirmarlo con el usuario.";
  }
  if (message.includes("invoice_rate_changed")) {
    return "La tarifa o la moneda del cliente cambió y no se creó el invoice. Pedí un resumen nuevo (sin confirm) y volvé a confirmarlo con el usuario.";
  }
  if (message.includes("invoice_client_archived")) return archivedMessage(client);
  if (message.includes("invoice_zero_rate")) return zeroRateMessage(client);
  if (message.includes("invoice_client_not_found")) return `El cliente ${client.name} ya no existe.`;
  return `No pude crear el invoice: ${message}`;
}

function archivedMessage(client: Client): string {
  return `${client.name} está archivado. Desarchivalo desde Clientes en la app para poder facturarle.`;
}

function zeroRateMessage(client: Client): string {
  return `${client.name} no tiene tarifa por hora, así que no se puede armar el invoice. Hay que cargarla desde Clientes en la app: ${SITE_URL}/clients`;
}

/**
 * Dos pasos: sin `confirm` devuelve el resumen y no escribe nada; con el código
 * de ese resumen, crea. El código es un hash de todo lo que el usuario vio
 * (entradas, total, vencimiento, notas): si algo cambió, no coincide. Así el
 * modelo no puede crear un invoice sin haber pasado antes por el resumen, y no
 * hace falta guardar estado en el servidor.
 */
async function createInvoice(userId: string, args: Record<string, unknown>): Promise<string> {
  const clientRef = optionalText(args.client);
  if (!clientRef) throw new Error("Falta el cliente.");

  const fromArg = optionalText(args.from);
  const toArg = optionalText(args.to);
  const dueArg = optionalText(args.due_date);
  const ctx = fromArg && toArg ? null : await userContext(userId);
  const from = fromArg ? validDate(fromArg, "desde") : monthStartISO(ctx!.timeZone);
  const to = toArg ? validDate(toArg, "hasta") : monthEndISO(ctx!.timeZone);
  if (from > to) throw new Error(`El período está al revés: ${from} es posterior a ${to}.`);
  assertRange(from, to);
  const dueDate = dueArg ? validDate(dueArg, "de vencimiento") : null;

  const notes = optionalText(args.notes);
  if (notes && notes.length > MAX_INVOICE_NOTES) {
    throw new Error(`Las notas pueden tener hasta ${MAX_INVOICE_NOTES} caracteres (recibí ${notes.length}).`);
  }

  const client = resolveClient(await fetchClients(userId), clientRef);
  if (client.archived) {
    throw new Error(archivedMessage(client));
  }
  if (client.hourly_rate <= 0) throw new Error(zeroRateMessage(client));

  // Mismo criterio que el modal de la web: facturables, sin invoice, del período.
  type Row = Pick<TimeEntry, "id" | "entry_date" | "duration_minutes" | "description">;
  const admin = getAdminClient();
  const { data: entries, error: entriesError } = await fetchAllRows<Row>((first, last) =>
    admin
      .from("time_entries")
      .select("id, entry_date, duration_minutes, description", { count: "exact" })
      .eq("user_id", userId)
      .eq("client_id", client.id)
      .eq("billable", true)
      .is("invoice_id", null)
      .gte("entry_date", from)
      .lte("entry_date", to)
      .order("entry_date")
      .order("id")
      .range(first, last)
  );
  if (entriesError) throw new Error(`No pude leer las entradas: ${entriesError.message}`);
  if (entries.length === 0) {
    throw new Error(
      `${client.name} no tiene horas facturables sin facturar entre ${from} y ${to}. Si ya creaste el invoice, buscalo con list_invoices.`
    );
  }

  const minutes = entries.reduce((s, e) => s + e.duration_minutes, 0);
  const amount = amountFor(minutes, client.hourly_rate);
  const code = createHash("sha256")
    .update(
      JSON.stringify([
        client.id,
        client.hourly_rate,
        client.currency,
        from,
        to,
        dueDate,
        notes,
        entries.map((e) => [e.id, e.entry_date, e.duration_minutes, e.description]),
      ])
    )
    .digest("hex")
    .slice(0, 12);

  const confirm = optionalText(args.confirm);
  if (!confirm) {
    const shown = entries.slice(0, INVOICE_PREVIEW_ENTRIES);
    return JSON.stringify({
      created: false,
      client: client.name,
      period: { from, to },
      due_date: dueDate,
      notes,
      hours: formatDuration(minutes),
      minutes,
      hourly_rate: client.hourly_rate,
      amount,
      currency: client.currency,
      entries_count: entries.length,
      entries: shown.map((e) => ({
        date: e.entry_date,
        duration: formatDuration(e.duration_minutes),
        description: e.description,
      })),
      ...(entries.length > shown.length ? { entries_omitted: entries.length - shown.length } : {}),
      confirmation_code: code,
      next_step:
        "Todavía no se creó nada. Mostrale este resumen al usuario y, si lo aprueba, volvé a llamar a create_invoice con los mismos datos y confirm igual a confirmation_code.",
    });
  }
  if (confirm !== code) {
    throw new Error(
      "El código no corresponde a estos datos: cambió algo desde el resumen (las horas, la tarifa, el período, el vencimiento o las notas) y no se creó el invoice. Pedí un resumen nuevo (sin confirm) y volvé a confirmarlo con el usuario."
    );
  }

  // La función vuelve a validar todo dentro de la transacción: si las horas
  // cambian entre la lectura de arriba y esto, no queda nada a medias. El evento
  // `invoice_created` lo emite la base al insertar.
  const { data, error } = await admin.rpc("create_invoice_for_user", {
    p_user_id: userId,
    p_client_id: client.id,
    p_period_start: from,
    p_period_end: to,
    p_due_date: dueDate,
    p_entries: entries,
    p_expected_rate: client.hourly_rate,
    p_expected_currency: client.currency,
    p_notes: notes,
  });
  if (error || !data) throw new Error(invoiceError(error?.message ?? "sin respuesta de la base", client));
  const invoice = data as Invoice;

  return JSON.stringify({
    created: true,
    id: invoice.id,
    number: invoice.invoice_number,
    client: client.name,
    status: invoice.status,
    period: { from: invoice.period_start, to: invoice.period_end },
    due_date: invoice.due_date,
    hours: formatDuration(invoice.total_minutes),
    minutes: invoice.total_minutes,
    amount: invoice.total_amount,
    currency: invoice.currency,
    public_url: `${SITE_URL}/i/${invoice.share_token}`,
  });
}
