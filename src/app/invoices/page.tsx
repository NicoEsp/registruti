"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import Modal from "@/components/Modal";
import SampleInvoicePreview from "@/components/SampleInvoicePreview";
import UpgradeModal from "@/components/UpgradeModal";
import { UpgradeNudge, UsageMeter, usePlanStatus } from "@/components/PlanUsage";
import { supabase } from "@/lib/supabase";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { fetchInvoiceEntries } from "@/lib/invoiceEntries";
import { hasIssuerData } from "@/lib/invoiceIssuer";
import { COUNTRIES, countryFor, localeFor } from "@/lib/countries";
import { setUserProperties } from "@/lib/analytics";
import {
  ENTRY_ADDED_EVENT,
  NEW_INVOICE_CLIENT_PARAM,
  NEW_INVOICE_EVENT,
  NEW_INVOICE_FROM_PARAM,
  NEW_INVOICE_PARAM,
  NEW_INVOICE_TO_PARAM,
  consumeParam,
  useAppEvent,
  useOpenParam,
} from "@/lib/appEvents";
import { downloadInvoicePdf, type InvoiceIssuer } from "@/lib/invoicePdf";
import { fetchIssuer } from "@/lib/profile";
import { FREE_INVOICE_LIMIT, isInvoiceLimitError } from "@/lib/plan";
import { capture } from "@/lib/analytics";
import type { Client, Invoice, TimeEntry } from "@/lib/types";
import {
  formatDuration,
  formatMoney,
  formatShortDate,
  setMoneyLocale,
  toISODate,
} from "@/lib/format";
import { invoiceStatusLabel, invoiceStatusStyle } from "@/lib/invoiceStatus";

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none";

/** Clientes a los que el usuario no quiere que le sugiramos facturar. */
const DISMISSED_SUGGESTIONS_KEY = "registruti:invoice-suggestion-dismissed";

function readDismissedSuggestions(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_SUGGESTIONS_KEY);
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

export default function InvoicesPage() {
  return (
    <AppShell>
      <Invoices />
    </AppShell>
  );
}

function Invoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  // Distinto de `loading`, que vuelve a true en cada recarga: esto dice si la
  // lista de clientes ya llegó al menos una vez. El modal lo necesita para no
  // confundir el [] inicial con "no tiene clientes".
  const [clientsLoaded, setClientsLoaded] = useState(false);
  // true solo si la última carga de invoices terminó bien.
  const [invoicesFresh, setInvoicesFresh] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<"invoices" | "general" | null>(null);
  const [showNudge, setShowNudge] = useState(false);
  const [nudgePreset, setNudgePreset] = useState<{ clientId?: string; from?: string } | null>(
    null
  );
  const [dataVersion, setDataVersion] = useState(0);
  const { status: plan, syncedRevision } = usePlanStatus(dataVersion);
  const loadSeq = useRef(0);
  const [newClientId, setNewClientId] = useState<string | null>(null);
  const [newFrom, setNewFrom] = useState<string | null>(null);
  const [newTo, setNewTo] = useState<string | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [issuer, setIssuer] = useState<InvoiceIssuer | null>(null);
  const [unbilled, setUnbilled] = useState<Map<string, { minutes: number; earliest: string }>>(
    new Map()
  );
  // Un proyecto que no se factura (interno, pro bono) tiene horas "sin
  // facturar" para siempre: el banner se descarta por cliente y no vuelve.
  const [dismissedSuggestions, setDismissedSuggestions] = useState<Set<string>>(new Set());
  useEffect(() => {
    setDismissedSuggestions(readDismissedSuggestions());
    // Un descarte en otra pestaña también saca la sugerencia de esta.
    function onStorage(e: StorageEvent) {
      if (e.key === DISMISSED_SUGGESTIONS_KEY || e.key === null) {
        // Se suman, no se pisan: un descarte que no se pudo guardar vale igual
        // para esta visita.
        setDismissedSuggestions((prev) => new Set([...readDismissedSuggestions(), ...prev]));
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function dismissSuggestion(clientId: string) {
    // Se relee lo guardado: otra pestaña pudo descartar otros clientes.
    const next = new Set([...readDismissedSuggestions(), ...dismissedSuggestions]).add(clientId);
    setDismissedSuggestions(next);
    try {
      localStorage.setItem(DISMISSED_SUGGESTIONS_KEY, JSON.stringify([...next]));
    } catch {
      // Sin localStorage (modo privado) vale para esta visita.
    }
  }

  const loadData = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    const [invoicesRes, clientsRes, issuerData, unbilledRes] = await Promise.all([
      supabase.from("invoices").select("*").order("created_at", { ascending: false }),
      supabase.from("clients").select("*").order("name"),
      fetchIssuer(),
      // Sin rango de fechas: lo pendiente puede pasar el "Max rows" de PostgREST.
      fetchAllRows<Pick<TimeEntry, "client_id" | "duration_minutes" | "entry_date">>((first, last) =>
        supabase
          .from("time_entries")
          .select("client_id, duration_minutes, entry_date", { count: "exact" })
          .is("invoice_id", null)
          .eq("billable", true)
          .order("id")
          .range(first, last)
      ),
    ]);
    if (seq !== loadSeq.current) return;
    if (invoicesRes.error || clientsRes.error) {
      setInvoicesFresh(false);
      setError(invoicesRes.error?.message ?? clientsRes.error?.message ?? null);
    } else {
      setInvoices(invoicesRes.data);
      setClients(clientsRes.data);
      setClientsLoaded(true);
      setInvoicesFresh(true);
      setIssuer(issuerData);
      const map = new Map<string, { minutes: number; earliest: string }>();
      for (const e of unbilledRes.data ?? []) {
        const agg = map.get(e.client_id) ?? { minutes: 0, earliest: e.entry_date };
        agg.minutes += e.duration_minutes;
        if (e.entry_date < agg.earliest) agg.earliest = e.entry_date;
        map.set(e.client_id, agg);
      }
      setUnbilled(map);
      // Si solo falló la query de horas sin facturar, lo decimos en vez de
      // esconder el banner en silencio.
      setError(
        unbilledRes.error
          ? `No se pudieron cargar las horas sin facturar: ${unbilledRes.error.message}`
          : null
      );
    }
    setLoading(false);
    setDataVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Plan gratis: hasta FREE_INVOICE_LIMIT invoices en total. La lista manda
  // si la última carga salió bien. Si falló, se espera el conteo nuevo del plan.
  const freshPlanInvoices =
    syncedRevision === dataVersion && plan != null && plan.invoices != null ? plan.invoices : null;
  const invoiceCount = invoicesFresh ? invoices.length : freshPlanInvoices;
  const countSettled = !loading && syncedRevision === dataVersion;
  const countFailed = countSettled && plan !== null && invoiceCount === null;
  const atInvoiceLimit =
    plan !== null && invoiceCount !== null && !plan.pro && invoiceCount >= FREE_INVOICE_LIMIT;
  const oneInvoiceLeft =
    plan !== null &&
    plan.entitlementKnown &&
    !plan.pro &&
    invoiceCount === FREE_INVOICE_LIMIT - 1;

  // ?nueva=1, el atajo, o un clic mientras se recarga la lista. Decidir con el
  // conteo viejo se saltea el aviso del último invoice.
  const pendingInvoice = useRef<{ clientId?: string; from?: string } | null>(null);

  const openInvoice = useCallback(
    (preset?: { clientId?: string; from?: string }) => {
      if (!countSettled || plan === null) {
        pendingInvoice.current = preset ?? {};
        return;
      }
      if (invoiceCount === null) {
        pendingInvoice.current = preset ?? {};
        loadData();
        return;
      }
      if (atInvoiceLimit) {
        setUpgradeReason("invoices");
        return;
      }
      if (oneInvoiceLeft && !showNew) {
        setNudgePreset(preset ?? {});
        setShowNudge(true);
        return;
      }
      if (preset?.clientId) setNewClientId(preset.clientId);
      if (preset?.from) setNewFrom(preset.from);
      setShowNew(true);
    },
    [plan, countSettled, invoiceCount, atInvoiceLimit, oneInvoiceLeft, showNew, loadData]
  );
  const openNew = useCallback(() => openInvoice(), [openInvoice]);

  useEffect(() => {
    if (pendingInvoice.current === null || !countSettled || plan === null) return;
    if (invoiceCount === null) {
      pendingInvoice.current = null;
      return;
    }
    const preset = pendingInvoice.current;
    pendingInvoice.current = null;
    openInvoice(preset);
  }, [plan, countSettled, invoiceCount, openInvoice]);

  // Apertura del modal desde el atajo global (F / ⌘K), vía evento o ?nueva=1,
  // y refresco en vivo cuando se registra tiempo desde el atajo global.
  useAppEvent(NEW_INVOICE_EVENT, openNew);
  useAppEvent(ENTRY_ADDED_EVENT, loadData);
  // Cliente y período pedidos por URL (la carga del mes termina acá). Va antes
  // de useOpenParam: los efectos corren en orden y el modal toma estos valores
  // al montarse.
  useEffect(() => {
    const isDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const client = consumeParam(NEW_INVOICE_CLIENT_PARAM);
    const from = isDate(consumeParam(NEW_INVOICE_FROM_PARAM));
    const to = isDate(consumeParam(NEW_INVOICE_TO_PARAM));
    if (client) setNewClientId(client);
    if (from) setNewFrom(from);
    if (to) setNewTo(to);
  }, []);
  useOpenParam(NEW_INVOICE_PARAM, openNew);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  // Cliente activo con más horas facturables pendientes, para sugerir la factura.
  const topUnbilled = useMemo(() => {
    let best: { clientId: string; minutes: number; earliest: string } | null = null;
    for (const [clientId, agg] of unbilled) {
      const client = clientById.get(clientId);
      if (!client || client.archived || dismissedSuggestions.has(clientId)) continue;
      if (!best || agg.minutes > best.minutes) best = { clientId, ...agg };
    }
    return best;
  }, [unbilled, clientById, dismissedSuggestions]);

  async function handleDownloadPdf(inv: Invoice) {
    const client = clientById.get(inv.client_id);
    if (!client) {
      setError("No se encontró el cliente del invoice.");
      return;
    }
    setPdfBusyId(inv.id);
    try {
      const { data: entries, error: err } = await fetchInvoiceEntries(inv.id);
      if (err) {
        setError(err.message);
        return;
      }
      downloadInvoicePdf({
        invoice: inv,
        clientName: client.name,
        clientContact: client.contact_name,
        clientEmail: client.email,
        entries: entries ?? [],
        issuer,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el PDF.");
    } finally {
      // Solo limpiamos si sigue siendo esta fila: si el usuario disparó otra
      // descarga mientras tanto, no le pisamos su estado de carga.
      setPdfBusyId((cur) => (cur === inv.id ? null : cur));
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
          <button
            onClick={openNew}
            className="shrink-0 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            + Nuevo invoice
          </button>
        </div>
        <UsageMeter
          status={plan}
          invoicesUsed={!loading && invoicesFresh ? invoices.length : undefined}
          invoicesPending={!countFailed && (loading || invoiceCount === null)}
          onUpgrade={() => setUpgradeReason("general")}
        />
      </div>

      {(error || countFailed) && (
        <p className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          <span>{error ?? "No pudimos contar los invoices del plan gratis."}</span>
          {countFailed && (
            <button type="button" onClick={() => loadData()} className="font-medium underline">
              Reintentar
            </button>
          )}
        </p>
      )}

      {!loading && topUnbilled && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3">
          <p className="text-sm text-brand-900">
            Tenés{" "}
            <strong className="font-semibold">{formatDuration(topUnbilled.minutes)}</strong> sin
            facturar de{" "}
            <strong className="font-semibold">
              {clientById.get(topUnbilled.clientId)?.name}
            </strong>
            . ¿Armamos el PDF?
          </p>
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                // El período arranca en la entrada sin facturar más vieja, para
                // que el modal muestre exactamente las horas que promete el banner.
                openInvoice({ clientId: topUnbilled.clientId, from: topUnbilled.earliest });
              }}
              className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
            >
              Armar invoice
            </button>
            <button
              type="button"
              onClick={() => dismissSuggestion(topUnbilled.clientId)}
              aria-label={`No sugerir invoices para ${
                clientById.get(topUnbilled.clientId)?.name ?? "este cliente"
              }`}
              title="No sugerir para este cliente"
              className="rounded-lg p-1.5 text-brand-700 hover:bg-brand-100"
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M5 5l10 10M15 5 5 15" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Cargando…</p>
      ) : invoices.length === 0 ? (
        // Sin invoices todavía: en vez de un hueco, el invoice de muestra. Es
        // lo que la persona vino a ver y lo último que llegaba a ver.
        <div>
          <p className="py-6 text-center text-sm text-slate-400">
            Todavía no generaste invoices. El primero sale de tus horas cargadas, y queda así:
          </p>
          <SampleInvoicePreview />
        </div>
      ) : (
        <>
        {/* Mobile: tarjetas */}
        <div className="space-y-3 md:hidden">
          {invoices.map((inv) => (
            <div key={inv.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href={`/invoices/${inv.id}`}
                  className="truncate font-medium text-brand-600 hover:underline"
                >
                  {inv.invoice_number}
                </Link>
                <span
                  className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${invoiceStatusStyle(inv)}`}
                >
                  {invoiceStatusLabel(inv)}
                </span>
              </div>
              <p className="mt-1 truncate text-sm text-slate-700">
                {clientById.get(inv.client_id)?.name ?? "—"}
              </p>
              <p className="text-xs text-slate-500">
                {formatShortDate(inv.period_start)} – {formatShortDate(inv.period_end)} ·{" "}
                <span className="font-mono">{formatDuration(inv.total_minutes)}</span>
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="font-semibold">
                  {formatMoney(inv.total_amount, inv.currency)}
                </span>
                <div className="flex gap-2">
                  <Link
                    href={`/invoices/${inv.id}`}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
                  >
                    Ver
                  </Link>
                  <button
                    onClick={() => handleDownloadPdf(inv)}
                    disabled={pdfBusyId === inv.id}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
                  >
                    {pdfBusyId === inv.id ? "…" : "Descargar"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop: tabla */}
        <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Número</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Período</th>
                <th className="px-4 py-3">Horas</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="font-medium text-brand-600 hover:underline"
                    >
                      {inv.invoice_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{clientById.get(inv.client_id)?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {formatShortDate(inv.period_start)} – {formatShortDate(inv.period_end)}
                  </td>
                  <td className="px-4 py-3 font-mono">{formatDuration(inv.total_minutes)}</td>
                  <td className="px-4 py-3 text-right font-medium">
                    {formatMoney(inv.total_amount, inv.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${invoiceStatusStyle(inv)}`}
                    >
                      {invoiceStatusLabel(inv)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Link
                        href={`/invoices/${inv.id}`}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                      >
                        Ver
                      </Link>
                      <button
                        onClick={() => handleDownloadPdf(inv)}
                        disabled={pdfBusyId === inv.id}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
                      >
                        {pdfBusyId === inv.id ? "…" : "Descargar"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      {showNew && (
        <NewInvoiceModal
          clients={clients.filter((c) => !c.archived)}
          clientsLoaded={clientsLoaded}
          issuer={issuer}
          initialClientId={newClientId}
          initialFrom={newFrom}
          initialTo={newTo}
          onClose={() => {
            setShowNew(false);
            setNewClientId(null);
            setNewFrom(null);
            setNewTo(null);
          }}
          onLimit={() => {
            setShowNew(false);
            setNewClientId(null);
            setNewFrom(null);
            setNewTo(null);
            setUpgradeReason("invoices");
          }}
          onRateChanged={loadData}
          onCreated={() => {
            setShowNew(false);
            setNewClientId(null);
            setNewFrom(null);
            setNewTo(null);
            loadData();
          }}
        />
      )}

      {showNudge && (
        <UpgradeNudge
          trigger="last_invoice"
          onUpgrade={() => {
            setShowNudge(false);
            setNudgePreset(null);
            setUpgradeReason("general");
          }}
          onContinue={() => {
            const preset = nudgePreset;
            setShowNudge(false);
            setNudgePreset(null);
            if (preset?.clientId) setNewClientId(preset.clientId);
            if (preset?.from) setNewFrom(preset.from);
            setShowNew(true);
          }}
          onClose={() => {
            setShowNudge(false);
            setNudgePreset(null);
          }}
        />
      )}

      {upgradeReason && (
        <UpgradeModal reason={upgradeReason} onClose={() => setUpgradeReason(null)} />
      )}
    </div>
  );
}

function NewInvoiceModal({
  clients,
  clientsLoaded,
  issuer,
  initialClientId,
  initialFrom,
  initialTo,
  onClose,
  onLimit,
  onCreated,
  onRateChanged,
}: {
  clients: Client[];
  clientsLoaded: boolean;
  issuer: InvoiceIssuer | null;
  initialClientId?: string | null;
  initialFrom?: string | null;
  initialTo?: string | null;
  onClose: () => void;
  onLimit: () => void;
  onCreated: () => void;
  /** La tarifa guardada ya no es la del resumen: recargar los clientes. */
  onRateChanged: () => void;
}) {
  const now = new Date();
  const [clientId, setClientId] = useState(initialClientId ?? "");
  const [from, setFrom] = useState(
    initialFrom ?? toISODate(new Date(now.getFullYear(), now.getMonth(), 1))
  );
  const [to, setTo] = useState(
    initialTo ?? toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0))
  );
  const [dueDate, setDueDate] = useState("");
  const [preview, setPreview] = useState<TimeEntry[] | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  // Se incrementa para volver a pedir el preview con los mismos filtros.
  const [previewNonce, setPreviewNonce] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Datos del emisor. Se piden acá y no en el wizard de bienvenida porque
  // este es el primer momento en que hacen falta; solo si el perfil está
  // vacío, y siguen siendo opcionales.
  const askIssuer = !hasIssuerData(issuer);
  const [country, setCountry] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [taxId, setTaxId] = useState("");

  // Una vez por apertura del modal: quien llega a la factura sin nada que
  // facturar es la señal de que el orden del producto no le cerró.
  const blockedRef = useRef(false);
  function captureBlocked(reason: "no_clients" | "no_billable_hours") {
    if (blockedRef.current) return;
    blockedRef.current = true;
    capture("invoice_blocked", { reason });
  }
  // Recién cuando la lista cargó: el modal puede abrirse con la query en vuelo
  // (?nueva=1 desde la paleta o la PWA, el atajo F) y `clients` ser el []
  // inicial de alguien que sí tiene clientes.
  const noClients = clientsLoaded && clients.length === 0;
  useEffect(() => {
    if (noClients) captureBlocked("no_clients");
  }, [noClients]);

  const client = clients.find((c) => c.id === clientId);

  useEffect(() => {
    // Mientras carga no queda el preview de otros filtros: "Crear" usaría un
    // total que no corresponde al período elegido.
    setPreview(null);
    setPreviewError(null);
    if (!clientId) return;
    let cancelled = false;
    // Paginado: un período largo pasa el "Max rows" de PostgREST y el total
    // del invoice tiene que incluir todas las entradas.
    fetchAllRows<TimeEntry>((first, last) =>
      supabase
        .from("time_entries")
        .select("*", { count: "exact" })
        .eq("client_id", clientId)
        .eq("billable", true)
        .is("invoice_id", null)
        .gte("entry_date", from)
        .lte("entry_date", to)
        .order("id")
        .range(first, last)
    ).then(({ data, error: err }) => {
      if (cancelled) return;
      if (err) setPreviewError(err.message);
      else {
        setPreview(data);
        if (data.length === 0) captureBlocked("no_billable_hours");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [clientId, from, to, previewNonce]);

  const totalMinutes = preview?.reduce((s, e) => s + e.duration_minutes, 0) ?? 0;
  // Sin tarifa no hay invoice: se pide acá mismo y queda guardada en el cliente.
  // La tarifa que este modal ya le guardó al cliente. La lista de clientes no
  // se recarga en cada intento, así que sin esto un reintento (por ejemplo
  // tras "las horas cambiaron") volvería a pedir la tarifa y chocaría contra
  // la que él mismo guardó.
  const [savedRate, setSavedRate] = useState<{ clientId: string; rate: number } | null>(null);
  const storedRate = !client
    ? 0
    : client.hourly_rate <= 0 && savedRate?.clientId === client.id
      ? savedRate.rate
      : client.hourly_rate;
  const needsRate = !!client && storedRate <= 0;
  const [rateText, setRateText] = useState("");
  const typedRate = Number(rateText.replace(",", "."));
  const rate = !client
    ? 0
    : needsRate
      ? Number.isFinite(typedRate) && typedRate > 0
        ? Math.round(typedRate * 100) / 100
        : 0
      : storedRate;
  const totalAmount = (totalMinutes / 60) * rate;

  async function handleCreate() {
    if (!client || !preview || preview.length === 0 || rate <= 0) return;
    setBusy(true);
    setError(null);
    // Los datos del emisor van a Ajustes (el perfil), no al invoice: el
    // próximo ya los tiene. Solo los campos que se cargaron: un vacío no debe
    // pisar con null lo que ya hay en el perfil (el país, por ejemplo, que
    // puede estar aunque hasIssuerData no lo mire).
    if (askIssuer && (country || businessName.trim() || taxId.trim())) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { error: profileErr } = await supabase.from("profiles").upsert({
          user_id: user.id,
          ...(businessName.trim() ? { business_name: businessName.trim() } : {}),
          ...(taxId.trim() ? { tax_id: taxId.trim() } : {}),
          ...(country ? { country } : {}),
        });
        if (profileErr) {
          setBusy(false);
          setError(`No se pudieron guardar tus datos de emisor: ${profileErr.message}`);
          return;
        }
        if (country) {
          setMoneyLocale(localeFor(country));
          setUserProperties({ country });
        }
      }
    }
    // Cliente creado al vuelo, sin tarifa: se le guarda la que se cargó acá
    // antes de facturar. Un invoice en $0 no se emite (lo frena también la base).
    if (needsRate) {
      // Solo si sigue sin tarifa: si otra pestaña ya le cargó una, no se pisa.
      const { data: updated, error: rateErr } = await supabase
        .from("clients")
        .update({ hourly_rate: rate })
        .eq("id", client.id)
        .lte("hourly_rate", 0)
        .select("id");
      if (rateErr) {
        setBusy(false);
        setError(`No se pudo guardar la tarifa: ${rateErr.message}`);
        return;
      }
      if (!updated || updated.length === 0) {
        setBusy(false);
        setError(
          "El cliente ya tiene una tarifa cargada desde otro lado. Revisá el monto y volvé a intentar."
        );
        setRateText("");
        onRateChanged();
        return;
      }
      setSavedRate({ clientId: client.id, rate });
    }
    // Todo en una transacción de la base (migración 20261203000014): numera,
    // inserta el invoice con sus totales y marca exactamente las entradas del
    // resumen. Si una se borró, se editó o se facturó entre el resumen y el
    // clic (otra pestaña, el MCP), no queda nada a medias ni se cuenta el
    // evento `invoice_created`, que sale del insert.
    const { error: invErr } = await supabase.rpc("create_invoice", {
      p_client_id: client.id,
      p_period_start: from,
      p_period_end: to,
      p_due_date: dueDate || null,
      p_entry_ids: preview.map((e) => e.id),
      p_expected_minutes: totalMinutes,
      p_expected_rate: rate,
      p_expected_currency: client.currency,
    });
    setBusy(false);
    if (invErr) {
      // El límite del plan gratis lo aplica un trigger de la base: si saltó,
      // abrimos el paywall en vez de mostrar el error crudo.
      if (isInvoiceLimitError(invErr.message)) onLimit();
      else if (invErr.message.includes("invoice_entries_changed")) {
        setError(
          "Las horas del período cambiaron mientras armabas el invoice. Revisá el resumen y volvé a intentar."
        );
        setPreviewNonce((n) => n + 1);
      } else if (invErr.message.includes("invoice_rate_changed")) {
        setError(
          "La tarifa o la moneda del cliente cambió mientras armabas el invoice. Revisá el monto y volvé a intentar."
        );
        setRateText("");
        setSavedRate(null);
        onRateChanged();
      } else if (invErr.message.includes("invoice_zero_rate")) {
        setError("El cliente no tiene tarifa por hora. Cargala para poder facturarle.");
        // Otra pestaña la dejó en 0: con los clientes recargados aparece el
        // campo para cargarla acá mismo.
        setRateText("");
        setSavedRate(null);
        onRateChanged();
      } else setError(invErr.message);
      return;
    }
    onCreated();
  }

  return (
    <Modal title="Nuevo invoice" onClose={onClose}>
      <div className="space-y-3">
        {/* Un invoice no es un comprobante de ARCA/DGI/SII. Se dice en el
            momento de armarlo, que es cuando aparece la duda. */}
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-500">
          Es un documento comercial con el detalle de horas y el monto a cobrar: no tiene validez
          fiscal. Tu factura electrónica la seguís emitiendo como siempre.
        </p>

        {noClients && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Todavía no tenés horas cargadas, y el invoice sale de las horas. Cargá la primera en
            el{" "}
            <Link href="/tracker" onClick={onClose} className="font-medium underline">
              Tracker
            </Link>{" "}
            y volvé acá.
          </p>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Cliente</label>
          <select
            value={clientId}
            onChange={(e) => {
              setClientId(e.target.value);
              setRateText("");
            }}
            className={`${INPUT_CLASS} bg-white`}
          >
            <option value="">Elegir…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-500">Desde</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-500">Hasta</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">
            Vencimiento (opcional)
          </label>
          <input
            type="date"
            value={dueDate}
            min={toISODate(now)}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <p className="mt-1 text-xs text-slate-400">
            Pasada esta fecha, el invoice enviado se marca como vencido.
          </p>
        </div>

        {askIssuer && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <p className="text-sm font-medium text-slate-700">Tus datos en el invoice</p>
            <p className="text-xs text-slate-500">
              Opcional. Aparecen como “De:” en el PDF y quedan guardados en Ajustes para las
              próximas.
            </p>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              aria-label="País"
              className={`${INPUT_CLASS} bg-white`}
            >
              <option value="">País…</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
            <input
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Tu nombre o razón social"
              aria-label="Nombre o razón social"
              className={INPUT_CLASS}
            />
            <input
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              placeholder={`${countryFor(country)?.taxIdLabel ?? "CUIT / ID fiscal"} (ej. ${
                countryFor(country)?.taxIdPlaceholder ?? "20-12345678-9"
              })`}
              aria-label={countryFor(country)?.taxIdLabel ?? "CUIT / ID fiscal"}
              className={INPUT_CLASS}
            />
          </div>
        )}

        {needsRate && (
          <div className="rounded-lg bg-amber-50 p-3">
            <label
              htmlFor="invoice-rate"
              className="mb-1 block text-sm font-medium text-amber-900"
            >
              {client.name} no tiene tarifa por hora ({client.currency})
            </label>
            <input
              id="invoice-rate"
              value={rateText}
              onChange={(e) => setRateText(e.target.value)}
              inputMode="decimal"
              placeholder="Ej: 40"
              className={`${INPUT_CLASS} bg-white`}
            />
            <p className="mt-1 text-xs text-amber-800">
              Hace falta para calcular el monto. Queda guardada en el cliente.
            </p>
          </div>
        )}

        {client && preview && (
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            {preview.length === 0 ? (
              <p className="text-slate-500">
                No hay horas facturables sin facturar en este período. Para que una hora entre,
                marcala como facturable en el{" "}
                <Link
                  href="/tracker"
                  onClick={onClose}
                  className="font-medium text-brand-600 underline-offset-2 hover:underline"
                >
                  Tracker
                </Link>
                : el checkbox Facturable está junto a la duración.
              </p>
            ) : (
              <>
                <p className="flex justify-between">
                  <span className="text-slate-500">Entradas a facturar</span>
                  <span className="font-medium">{preview.length}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-slate-500">Horas</span>
                  <span className="font-mono font-medium">{formatDuration(totalMinutes)}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-slate-500">
                    Tarifa ({formatMoney(rate, client.currency)}/h)
                  </span>
                  <span className="font-semibold">
                    {formatMoney(totalAmount, client.currency)}
                  </span>
                </p>
              </>
            )}
          </div>
        )}

        {client && !preview && !previewError && (
          <p className="text-sm text-slate-400">Buscando horas sin facturar…</p>
        )}

        {previewError && <p className="text-sm text-red-600">{previewError}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            onClick={handleCreate}
            disabled={busy || !client || !preview || preview.length === 0 || rate <= 0}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {busy ? "Creando…" : "Crear invoice"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
