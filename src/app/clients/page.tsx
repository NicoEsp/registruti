"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import ConfirmDialog from "@/components/ConfirmDialog";
import Modal from "@/components/Modal";
import UpgradeModal from "@/components/UpgradeModal";
import { UpgradeNudge, UsageMeter, isConfirmedFree, usePlanStatus } from "@/components/PlanUsage";
import { supabase } from "@/lib/supabase";
import { fetchAllRows } from "@/lib/fetchAllRows";
import {
  NEW_CLIENT_EVENT,
  NEW_CLIENT_PARAM,
  TRACKER_CLIENT_PARAM,
  useAppEvent,
  useOpenParam,
} from "@/lib/appEvents";
import { countryFor } from "@/lib/countries";
import { fetchProfile } from "@/lib/profile";
import { FREE_CLIENT_LIMIT, isClientLimitError } from "@/lib/plan";
import { CLIENT_COLORS, CURRENCIES, type Client, type TimeEntry } from "@/lib/types";
import { formatDuration, formatMoney } from "@/lib/format";
import { capture } from "@/lib/analytics";

export default function ClientsPage() {
  return (
    <AppShell>
      <Clients />
    </AppShell>
  );
}

function Clients() {
  const router = useRouter();
  const [clients, setClients] = useState<Client[]>([]);
  const [totals, setTotals] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState<Client | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<"clients" | "general" | null>(null);
  const [showNudge, setShowNudge] = useState(false);
  // Moneda sugerida para clientes nuevos, según el país del perfil.
  const [defaultCurrency, setDefaultCurrency] = useState("USD");
  const [dataVersion, setDataVersion] = useState(0);
  // true solo si la última carga de la lista terminó bien. Una recarga que
  // falla deja la lista vieja en pantalla, pero el conteo pasa al plan.
  const [clientsFresh, setClientsFresh] = useState(false);
  const { status: plan, syncedRevision } = usePlanStatus(dataVersion);
  const loadSeq = useRef(0);

  useEffect(() => {
    fetchProfile().then((profile) => {
      const currency = countryFor(profile?.country ?? null)?.currency;
      if (currency) setDefaultCurrency(currency);
    });
  }, []);

  const loadData = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    // Los totales son de toda la historia y PostgREST corta cada respuesta en
    // "Max rows": se pagina para no perder entradas pasadas las primeras 1000.
    const [clientsRes, entriesRes] = await Promise.all([
      supabase.from("clients").select("*").order("name"),
      fetchAllRows<Pick<TimeEntry, "client_id" | "duration_minutes">>((first, last) =>
        supabase
          .from("time_entries")
          .select("client_id, duration_minutes", { count: "exact" })
          .order("id")
          .range(first, last)
      ),
    ]);
    // Una carga más nueva ya empezó. Esta no publica la lista ni suelta loading.
    if (seq !== loadSeq.current) return;
    if (clientsRes.error || entriesRes.error) {
      setClientsFresh(false);
      setError(clientsRes.error?.message ?? entriesRes.error?.message ?? null);
    } else {
      setClients(clientsRes.data);
      setClientsFresh(true);
      const map = new Map<string, number>();
      for (const e of entriesRes.data) {
        map.set(e.client_id, (map.get(e.client_id) ?? 0) + e.duration_minutes);
      }
      setTotals(map);
      setError(null);
    }
    setLoading(false);
    setDataVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Plan gratis: hasta FREE_CLIENT_LIMIT clientes activos (no archivados).
  // Con la lista cargada manda esa lista. Si nunca llegó, el conteo del plan.
  const listedActive = clients.filter((c) => !c.archived).length;
  const freshPlanClients =
    syncedRevision === dataVersion && plan != null && plan.activeClients != null
      ? plan.activeClients
      : null;
  // Lista nueva si la última carga salió bien. Si falló, el conteo del plan
  // recién leído. null: todavía no hay un conteo de esta recarga.
  const activeCount = clientsFresh ? listedActive : freshPlanClients;
  // loading o el plan de esta recarga todavía en vuelo: hay que esperar.
  // Si ya terminó y el conteo sigue en null, falló: no se deja el alta colgada.
  const countSettled = !loading && syncedRevision === dataVersion;
  const countFailed = countSettled && plan !== null && activeCount === null;
  const atClientLimit =
    plan !== null && activeCount !== null && !plan.pro && activeCount >= FREE_CLIENT_LIMIT;

  // Apertura del alta desde la command palette, vía evento o ?nuevo=1.
  // Si ya hay un formulario abierto (alta o edición), no lo pisamos.
  const formOpenRef = useRef(false);
  formOpenRef.current = showForm || editing !== null;
  // ?nuevo=1 puede llegar antes de que resuelva el plan. Sin esto el alta se
  // abre aunque ya estén los 3 clientes en uso.
  const pendingNewClient = useRef(false);
  const openNewForm = () => {
    if (formOpenRef.current) return;
    if (!countSettled || plan === null) {
      pendingNewClient.current = true;
      return;
    }
    if (activeCount === null) {
      pendingNewClient.current = true;
      loadData();
      return;
    }
    // Al topar el límite no se abre el alta. Si el plan gratis está confirmado,
    // primero el aviso; si la consulta falló, el paywall de siempre.
    if (atClientLimit) {
      if (isConfirmedFree(plan)) setShowNudge(true);
      else setUpgradeReason("clients");
      return;
    }
    setEditing(null);
    setShowForm(true);
  };
  useAppEvent(NEW_CLIENT_EVENT, openNewForm);
  useOpenParam(NEW_CLIENT_PARAM, openNewForm);

  useEffect(() => {
    if (!pendingNewClient.current || !countSettled || plan === null) return;
    if (activeCount === null) {
      pendingNewClient.current = false;
      return;
    }
    pendingNewClient.current = false;
    openNewForm();
  }, [plan, countSettled, activeCount, atClientLimit]);

  async function toggleArchived(client: Client) {
    const { error: err } = await supabase
      .from("clients")
      .update({ archived: !client.archived })
      .eq("id", client.id);
    if (err) setError(err.message);
    else loadData();
  }

  async function confirmDelete() {
    if (!deleting) return;
    const { error: err } = await supabase.from("clients").delete().eq("id", deleting.id);
    setDeleting(null);
    if (err) setError(err.message);
    else loadData();
  }

  const visible = clients.filter((c) => showArchived || !c.archived);
  const archivedCount = clients.filter((c) => c.archived).length;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
          <button
            onClick={openNewForm}
            className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            + Nuevo cliente
          </button>
        </div>
        <UsageMeter
          status={plan}
          clientsUsed={!loading && clientsFresh ? listedActive : undefined}
          clientsPending={!countFailed && (loading || activeCount === null)}
          onUpgrade={() => setUpgradeReason("general")}
        />
      </div>

      {(error || countFailed) && (
        <p className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          <span>{error ?? "No pudimos contar los clientes del plan gratis."}</span>
          {countFailed && (
            <button type="button" onClick={() => loadData()} className="font-medium underline">
              Reintentar
            </button>
          )}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Cargando…</p>
      ) : visible.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-400">
          Todavía no tenés clientes. Agregá el primero, o cargá tu primera hora directo en el{" "}
          <Link href="/tracker" className="font-medium text-indigo-600 hover:underline">
            Tracker
          </Link>
          : el cliente se crea en el mismo paso.
        </p>
      ) : (
        <>
        {/* Mobile: tarjetas */}
        <div className="space-y-3 md:hidden">
          {visible.map((client) => (
            <div
              key={client.id}
              className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${
                client.archived ? "opacity-60" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: client.color }}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {client.name}
                      {client.archived && (
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
                          Archivado
                        </span>
                      )}
                    </p>
                    {(client.contact_name || client.email) && (
                      <p className="truncate text-xs text-slate-500">
                        {[client.contact_name, client.email].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    onClick={() => setEditing(client)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-indigo-600"
                    title="Editar"
                  >
                    ✎
                  </button>
                  <button
                    onClick={() => toggleArchived(client)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-amber-600"
                    title={client.archived ? "Desarchivar" : "Archivar"}
                  >
                    {client.archived ? "📂" : "📁"}
                  </button>
                  <button
                    onClick={() => setDeleting(client)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-red-600"
                    title="Eliminar"
                  >
                    🗑
                  </button>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                <span className="text-slate-500">
                  {formatMoney(client.hourly_rate, client.currency)}/h
                </span>
                <span className="font-mono text-slate-700">
                  {formatDuration(totals.get(client.id) ?? 0)}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop: tabla */}
        <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Tarifa / hora</th>
                <th className="px-4 py-3">Horas trackeadas</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((client) => (
                <tr key={client.id} className={client.archived ? "opacity-50" : ""}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: client.color }}
                      />
                      <div>
                        <p className="font-medium">
                          {client.name}
                          {client.archived && (
                            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
                              Archivado
                            </span>
                          )}
                        </p>
                        {(client.contact_name || client.email) && (
                          <p className="text-xs text-slate-500">
                            {[client.contact_name, client.email].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {formatMoney(client.hourly_rate, client.currency)}
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {formatDuration(totals.get(client.id) ?? 0)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setEditing(client)}
                      className="mr-3 text-slate-400 hover:text-indigo-600"
                      title="Editar"
                    >
                      ✎
                    </button>
                    <button
                      onClick={() => toggleArchived(client)}
                      className="mr-3 text-slate-400 hover:text-amber-600"
                      title={client.archived ? "Desarchivar" : "Archivar"}
                    >
                      {client.archived ? "📂" : "📁"}
                    </button>
                    <button
                      onClick={() => setDeleting(client)}
                      className="text-slate-400 hover:text-red-600"
                      title="Eliminar"
                    >
                      🗑
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      {archivedCount > 0 && (
        <button
          onClick={() => setShowArchived(!showArchived)}
          className="mt-4 text-sm text-slate-500 hover:text-slate-700"
        >
          {showArchived ? "Ocultar archivados" : `Mostrar archivados (${archivedCount})`}
        </button>
      )}

      {(showForm || editing) && (
        <ClientFormModal
          client={editing}
          defaultCurrency={defaultCurrency}
          onClose={() => {
            setShowForm(false);
            setEditing(null);
          }}
          onLimit={() => {
            setShowForm(false);
            setEditing(null);
            setUpgradeReason("clients");
          }}
          onSaved={(createdClient) => {
            setShowForm(false);
            setEditing(null);
            // Primer cliente: lo que sigue es cargar horas, no mirar la lista.
            // Al tracker con ese cliente ya elegido.
            if (createdClient && clients.length === 0) {
              router.push(`/tracker?${TRACKER_CLIENT_PARAM}=${createdClient.id}`);
              return;
            }
            loadData();
          }}
        />
      )}

      {showNudge && (
        <UpgradeNudge
          trigger="clients_full"
          onUpgrade={() => {
            setShowNudge(false);
            setUpgradeReason("general");
          }}
          onContinue={() => setShowNudge(false)}
          onClose={() => setShowNudge(false)}
        />
      )}

      {upgradeReason && (
        <UpgradeModal reason={upgradeReason} onClose={() => setUpgradeReason(null)} />
      )}

      {deleting && (
        <ConfirmDialog
          title="Eliminar cliente"
          message={
            (totals.get(deleting.id) ?? 0) > 0
              ? `"${deleting.name}" tiene ${formatDuration(
                  totals.get(deleting.id) ?? 0
                )} horas trackeadas. Se eliminan también sus entradas e invoices.`
              : `Se va a eliminar a "${deleting.name}".`
          }
          confirmLabel="Eliminar"
          danger
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function ClientFormModal({
  client,
  defaultCurrency,
  onClose,
  onLimit,
  onSaved,
}: {
  client: Client | null;
  defaultCurrency: string;
  onClose: () => void;
  onLimit: () => void;
  /** Recibe el cliente recién creado; null si fue una edición. */
  onSaved: (createdClient: Client | null) => void;
}) {
  const [name, setName] = useState(client?.name ?? "");
  const [contactName, setContactName] = useState(client?.contact_name ?? "");
  const [email, setEmail] = useState(client?.email ?? "");
  const [rate, setRate] = useState(client?.hourly_rate.toString() ?? "");
  const [currency, setCurrency] = useState(client?.currency ?? defaultCurrency);
  const [currencyTouched, setCurrencyTouched] = useState(false);

  // El default llega async (perfil): si es un alta y el usuario no tocó la
  // moneda, seguimos el default cuando resuelve para no guardar USD por error.
  useEffect(() => {
    if (!client && !currencyTouched) setCurrency(defaultCurrency);
  }, [client, currencyTouched, defaultCurrency]);
  const [color, setColor] = useState(
    client?.color ?? CLIENT_COLORS[Math.floor(Math.random() * CLIENT_COLORS.length)]
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: name.trim(),
      contact_name: contactName.trim() || null,
      email: email.trim() || null,
      hourly_rate: Number(rate) || 0,
      currency,
      color,
    };
    const { data, error: err } = client
      ? await supabase.from("clients").update(payload).eq("id", client.id).select().single()
      : await supabase.from("clients").insert(payload).select().single();
    setSaving(false);
    if (err) {
      // El límite lo aplica un trigger de la base: si saltó, abrimos el paywall
      // en vez de mostrar el error crudo.
      if (isClientLimitError(err.message)) onLimit();
      else setError(err.message);
      return;
    }
    // Solo el alta: editar un cliente no es activación.
    if (!client) {
      capture("client_created", {
        source: "clients",
        currency,
        has_rate: payload.hourly_rate > 0,
      });
    }
    onSaved(client ? null : (data as Client));
  }

  return (
    <Modal title={client ? "Editar cliente" : "Nuevo cliente"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Nombre *</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Empresa o cliente"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Contacto</label>
          <input
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder="Nombre de la persona de contacto"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-500">
              Tarifa por hora *
            </label>
            <input
              type="number"
              required
              min="0"
              step="0.01"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Moneda</label>
            <select
              value={currency}
              onChange={(e) => {
                setCurrencyTouched(true);
                setCurrency(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Color</label>
          <div className="flex flex-wrap gap-2">
            {CLIENT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`h-7 w-7 rounded-full border-2 ${
                  color === c ? "border-slate-900" : "border-transparent"
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {client ? "Guardar" : "Crear"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
