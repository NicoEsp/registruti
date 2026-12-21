"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import ClientSelect, { NEW_CLIENT_VALUE } from "@/components/ClientSelect";
import UpgradeModal from "@/components/UpgradeModal";
import { supabase } from "@/lib/supabase";
import { createClientQuick } from "@/lib/clients";
import {
  NEW_INVOICE_CLIENT_PARAM,
  NEW_INVOICE_FROM_PARAM,
  NEW_INVOICE_PARAM,
  NEW_INVOICE_TO_PARAM,
} from "@/lib/appEvents";
import type { Client } from "@/lib/types";
import {
  DAY_ABBREV,
  addDays,
  clampDuration,
  formatDuration,
  formatMoney,
  parseDuration,
  parseISODate,
  startOfWeek,
  toISODate,
} from "@/lib/format";

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none";

/** Minutos válidos de un texto de duración, o null si no se entiende. */
function toMinutes(text: string): number | null {
  const parsed = parseDuration(text);
  return parsed != null && parsed > 0 ? clampDuration(parsed) : null;
}

const MONTH_ABBREV = [
  "ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic",
];

/** "14 – 20 dic", "29 dic – 4 ene 2027": el año solo si no es el actual. */
function weekLabel(start: Date): string {
  const end = addDays(start, 6);
  const year = new Date().getFullYear();
  const yearOf = (d: Date) => (d.getFullYear() !== year ? ` ${d.getFullYear()}` : "");
  const endText = `${end.getDate()} ${MONTH_ABBREV[end.getMonth()]}${yearOf(end)}`;
  if (start.getMonth() === end.getMonth()) return `${start.getDate()} – ${endText}`;
  const startYear = start.getFullYear() !== end.getFullYear() ? yearOf(start) : "";
  return `${start.getDate()} ${MONTH_ABBREV[start.getMonth()]}${startYear} – ${endText}`;
}

/**
 * Carga de los días de una semana en un solo paso, para un cliente.
 *
 * La gente llega con las horas sabidas y las carga juntas: acá eso es una
 * grilla (un campo por día) en vez de N pasadas por el formulario del
 * tracker. Va por semana y no por mes: siete filas se ven enteras sin
 * scrollear y un error de carga queda acotado a una semana. Arranca en la
 * semana que el tracker tiene elegida.
 */
export default function WeekBulkEntry({
  clients: activeClients,
  initialClientId,
  initialWeekStart,
  onClose,
  onSaved,
}: {
  clients: Client[];
  initialClientId?: string;
  /** YYYY-MM-DD de cualquier día de la semana. Por defecto, la semana en curso. */
  initialWeekStart?: string;
  onClose: () => void;
  /** Se guardaron entradas: quien lo abre refresca su lista. */
  onSaved: () => void;
}) {
  const router = useRouter();
  // Clientes creados desde acá: si el insert de horas falla, el reintento los
  // encuentra en la lista en vez de crear otro con el mismo nombre.
  const [createdClients, setCreatedClients] = useState<Client[]>([]);
  const clients = useMemo(
    // Sin los que el tracker ya trae tras refrescar: si no, salen dos veces.
    () => [
      ...activeClients,
      ...createdClients.filter((c) => !activeClients.some((a) => a.id === c.id)),
    ],
    [activeClients, createdClients]
  );
  const [clientId, setClientId] = useState(
    initialClientId ?? (clients.length === 1 ? clients[0].id : "")
  );
  const [newClientName, setNewClientName] = useState("");
  const [weekStart, setWeekStart] = useState(() =>
    startOfWeek(initialWeekStart ? parseISODate(initialWeekStart) : new Date())
  );
  const [description, setDescription] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [fill, setFill] = useState("8:00");
  // Minutos ya cargados por día para este cliente y mes: evita duplicar.
  const [existing, setExisting] = useState<Map<string, number>>(new Map());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [done, setDone] = useState<{
    clientId: string;
    clientName: string;
    days: number;
    minutes: number;
    // Período del invoice que se ofrece: del 1 del mes al último día cargado.
    // Sale de lo guardado, no del selector: la semana se puede cambiar
    // mientras el insert está en vuelo.
    from: string;
    to: string;
  } | null>(null);

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );
  const from = toISODate(days[0]);
  const to = toISODate(days[6]);

  function shiftWeek(delta: number) {
    setWeekStart((cur) => addDays(cur, delta * 7));
    setValues({});
  }

  // Sin esto, un fallo de la consulta se ve igual que "no hay nada cargado".
  const [existingFailed, setExistingFailed] = useState(false);
  const creatingClient = clients.length === 0 || clientId === NEW_CLIENT_VALUE;
  const client = creatingClient ? undefined : clients.find((c) => c.id === clientId);

  useEffect(() => {
    setExisting(new Map());
    setExistingFailed(false);
    if (!client || !from) return;
    let cancelled = false;
    supabase
      .from("time_entries")
      .select("entry_date, duration_minutes")
      .eq("client_id", client.id)
      .gte("entry_date", from)
      .lte("entry_date", to)
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err || !data) {
          setExistingFailed(true);
          return;
        }
        const map = new Map<string, number>();
        for (const e of data) {
          map.set(e.entry_date, (map.get(e.entry_date) ?? 0) + e.duration_minutes);
        }
        setExisting(map);
      });
    return () => {
      cancelled = true;
    };
  }, [client, from, to]);

  const rows = days.map((d) => {
    const iso = toISODate(d);
    const text = (values[iso] ?? "").trim();
    const minutes = text ? toMinutes(text) : null;
    return { d, iso, text, minutes, invalid: text !== "" && minutes == null };
  });
  const filled = rows.filter((r) => r.minutes != null);
  const totalMinutes = filled.reduce((s, r) => s + (r.minutes ?? 0), 0);
  const hasInvalid = rows.some((r) => r.invalid);
  const fillMinutes = toMinutes(fill);
  const canSave =
    filled.length > 0 &&
    !hasInvalid &&
    (creatingClient ? newClientName.trim().length > 0 : clientId !== "");

  // Lunes a viernes sin valor, también los que todavía no pasaron: la idea
  // es poder cargar la semana que uno ya sabe que va a trabajar.
  function fillWeekdays() {
    if (fillMinutes == null) return;
    const text = formatDuration(fillMinutes);
    setValues((cur) => {
      const next = { ...cur };
      for (const d of days) {
        const iso = toISODate(d);
        const weekday = d.getDay() !== 0 && d.getDay() !== 6;
        if (weekday && !(next[iso] ?? "").trim()) next[iso] = text;
      }
      return next;
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError(null);
    let target = client;
    if (creatingClient) {
      const created = await createClientQuick({ name: newClientName, source: "tracker" });
      if (!created.ok) {
        setSaving(false);
        if (created.limit) setShowUpgrade(true);
        else setError(created.message);
        return;
      }
      target = created.client;
      setCreatedClients((cur) => [...cur, created.client]);
      setClientId(created.client.id);
      setNewClientName("");
    }
    if (!target) {
      setSaving(false);
      return;
    }
    const { error: err } = await supabase.from("time_entries").insert(
      filled.map((r) => ({
        client_id: target.id,
        entry_date: r.iso,
        duration_minutes: r.minutes,
        description: description.trim(),
        billable: true,
        source: "bulk_week",
      }))
    );
    setSaving(false);
    if (err) {
      setError(err.message);
      // El cliente nuevo ya existe y quedó elegido: el tracker lo refresca.
      if (creatingClient) onSaved();
      return;
    }
    onSaved();
    setDone({
      clientId: target.id,
      clientName: target.name,
      days: filled.length,
      minutes: totalMinutes,
      from: `${filled[0].iso.slice(0, 7)}-01`,
      to: filled[filled.length - 1].iso,
    });
  }

  if (done) {
    const params = new URLSearchParams({
      [NEW_INVOICE_PARAM]: "1",
      [NEW_INVOICE_CLIENT_PARAM]: done.clientId,
      [NEW_INVOICE_FROM_PARAM]: done.from,
      [NEW_INVOICE_TO_PARAM]: done.to,
    });
    return (
      <Modal title="Horas cargadas" onClose={onClose}>
        <p className="text-sm text-slate-600">
          ✓ {formatDuration(done.minutes)} h en {done.days} {done.days === 1 ? "día" : "días"} para{" "}
          <strong className="font-semibold text-slate-900">{done.clientName}</strong>.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          ¿Ya terminaste el mes?{" "}
          <button
            type="button"
            onClick={() => router.push(`/invoices?${params.toString()}`)}
            className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
          >
            Armá el invoice
          </button>
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
          >
            Listo
          </button>
          <button
            onClick={() => {
              shiftWeek(1);
              setDone(null);
            }}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Semana siguiente →
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <>
      <Modal title="Cargar la semana" onClose={onClose}>
        <form onSubmit={handleSave}>
          {/* Deshabilitado mientras guarda: lo que se edite con el insert en
              vuelo no se guardaría y se perdería al confirmar. */}
          <fieldset disabled={saving} className="min-w-0 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-500">Cliente</label>
              <ClientSelect
                clients={clients}
                value={clientId}
                onChange={setClientId}
                newName={newClientName}
                onNewNameChange={setNewClientName}
              />
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-500">Semana</span>
              <div className="flex items-center rounded-lg border border-slate-300">
                <button
                  type="button"
                  onClick={() => shiftWeek(-1)}
                  aria-label="Semana anterior"
                  className="rounded-l-lg px-2.5 py-2 text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                >
                  ‹
                </button>
                <span
                  aria-live="polite"
                  className="whitespace-nowrap px-1 text-sm tabular-nums text-slate-900"
                >
                  {weekLabel(weekStart)}
                </span>
                <button
                  type="button"
                  onClick={() => shiftWeek(1)}
                  aria-label="Semana siguiente"
                  className="rounded-r-lg px-2.5 py-2 text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                >
                  ›
                </button>
              </div>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              Descripción (opcional, va en todas las entradas)
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej: Desarrollo, consultoría…"
              className={INPUT_CLASS}
            />
          </div>

          <div className="rounded-lg bg-slate-50 p-3">
          <div className="flex items-end gap-2">
            <div className="w-24">
              <label className="mb-1 block text-xs font-medium text-slate-500">Lun a vie</label>
              <input
                value={fill}
                onChange={(e) => setFill(e.target.value)}
                aria-label="Horas por día hábil"
                className={`${INPUT_CLASS} bg-white font-mono`}
              />
            </div>
            <button
              type="button"
              onClick={fillWeekdays}
              disabled={fillMinutes == null}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Rellenar vacíos
            </button>
            <button
              type="button"
              onClick={() => setValues({})}
              className="ml-auto px-1 py-2 text-sm text-slate-500 hover:text-slate-800"
            >
              Limpiar
            </button>
          </div>
          {/* Arriba de la grilla: es la regla para llenarla. */}
          <p className="mt-2 text-xs text-slate-500">
            Escribí 8, 1:30, 1.5 o 90m. Máximo 8:00 por día; los días vacíos no se cargan.
          </p>
          </div>

          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {rows.map((r) => {
              const weekend = r.d.getDay() === 0 || r.d.getDay() === 6;
              const already = existing.get(r.iso);
              return (
                <li
                  key={r.iso}
                  className={`flex items-center gap-3 px-3 py-1.5 ${weekend ? "bg-slate-50" : ""}`}
                >
                  <label
                    htmlFor={`bulk-${r.iso}`}
                    className={`w-14 shrink-0 text-sm ${
                      weekend ? "text-slate-400" : "text-slate-700"
                    }`}
                  >
                    {DAY_ABBREV[r.d.getDay()]} {r.d.getDate()}
                  </label>
                  <input
                    id={`bulk-${r.iso}`}
                    value={values[r.iso] ?? ""}
                    onChange={(e) => setValues((cur) => ({ ...cur, [r.iso]: e.target.value }))}
                    onBlur={() => {
                      if (r.minutes != null) {
                        setValues((cur) => ({ ...cur, [r.iso]: formatDuration(r.minutes!) }));
                      }
                    }}
                    placeholder="—"
                    aria-invalid={r.invalid}
                    className={`w-20 rounded-lg border bg-white px-2.5 py-1.5 font-mono text-sm focus:outline-none ${
                      r.invalid
                        ? "border-red-400 focus:border-red-500"
                        : "border-slate-300 focus:border-brand-500"
                    }`}
                  />
                  {already ? (
                    <span className="text-xs text-amber-700">
                      ya hay {formatDuration(already)}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {existingFailed && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              No se pudo consultar lo que ya tenías cargado esta semana para este cliente. Revisá
              el tracker antes de guardar para no duplicar horas.
            </p>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <p className="min-w-0 text-sm text-slate-600">
              <strong className="font-mono font-semibold text-slate-900">
                {formatDuration(totalMinutes)}
              </strong>{" "}
              h
              {client && client.hourly_rate > 0 && totalMinutes > 0 ? (
                <span className="block truncate text-xs text-slate-500">
                  {formatMoney((totalMinutes / 60) * client.hourly_rate, client.currency)}
                </span>
              ) : null}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="hidden rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 sm:block"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || !canSave}
                className="whitespace-nowrap rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {saving
                  ? "Guardando…"
                  : `Cargar ${filled.length || ""} ${filled.length === 1 ? "día" : "días"}`}
              </button>
            </div>
          </div>
          </fieldset>
        </form>
      </Modal>
      {showUpgrade && <UpgradeModal reason="clients" onClose={() => setShowUpgrade(false)} />}
    </>
  );
}
