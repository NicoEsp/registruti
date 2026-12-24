"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import HoursChart, { type HoursSeries } from "@/components/HoursChart";
import {
  addMoney,
  amountFor,
  rateFor,
  summarizeByClient,
  type ClientBilling,
  type InvoiceRate,
  type Money,
} from "@/lib/billing";
import { supabase } from "@/lib/supabase";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { Client, TimeEntry } from "@/lib/types";
import {
  DAY_ABBREV,
  addDays,
  formatDuration,
  formatMoney,
  formatShortDate,
  parseISODate,
  startOfWeek,
  toISODate,
} from "@/lib/format";

type Preset = "week" | "month" | "lastMonth" | "custom";
type GroupBy = "client" | "billable";

// brand-600 y brand-200 (globals.css): mismo tono, oscuro lo que se cobra.
const BILLABLE_COLOR = "#4447aa";
const NON_BILLABLE_COLOR = "#cbd2f7";

function presetRange(preset: Preset): { from: string; to: string } {
  const now = new Date();
  if (preset === "week") {
    const start = startOfWeek(now);
    return { from: toISODate(start), to: toISODate(addDays(start, 6)) };
  }
  if (preset === "month") {
    return {
      from: toISODate(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    };
  }
  // lastMonth
  return {
    from: toISODate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    to: toISODate(new Date(now.getFullYear(), now.getMonth(), 0)),
  };
}

export default function ReportsPage() {
  return (
    <AppShell>
      <Reports />
    </AppShell>
  );
}

function Reports() {
  const [preset, setPreset] = useState<Preset>("month");
  const [range, setRange] = useState(() => presetRange("month"));
  const [clientFilter, setClientFilter] = useState("all");
  const [groupBy, setGroupBy] = useState<GroupBy>("client");
  const [clients, setClients] = useState<Client[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [invoiceRates, setInvoiceRates] = useState<Map<string, InvoiceRate>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function applyPreset(p: Preset) {
    setPreset(p);
    if (p !== "custom") setRange(presetRange(p));
  }

  useEffect(() => {
    // Si el rango o el cliente cambian mientras carga, la respuesta vieja se
    // descarta: paginada puede llegar después de la nueva y pisarla.
    let cancelled = false;
    setLoading(true);
    (async () => {
      // El rango personalizado no tiene tope y PostgREST corta cada respuesta en
      // "Max rows": se pagina para que totales y CSV incluyan todas las entradas.
      const [clientsRes, entriesRes, invoicesRes] = await Promise.all([
        supabase.from("clients").select("*").order("name"),
        fetchAllRows<TimeEntry>((first, last) => {
          let query = supabase
            .from("time_entries")
            .select("*", { count: "exact" })
            .gte("entry_date", range.from)
            .lte("entry_date", range.to);
          if (clientFilter !== "all") query = query.eq("client_id", clientFilter);
          return query.order("id").range(first, last);
        }),
        // Las horas facturadas valen lo que dice su invoice, no la tarifa de hoy.
        fetchAllRows<InvoiceRate>((first, last) =>
          supabase
            .from("invoices")
            .select("id, hourly_rate, currency", { count: "exact" })
            .order("id")
            .range(first, last)
        ),
      ]);
      if (cancelled) return;
      const failed = clientsRes.error ?? entriesRes.error ?? invoicesRes.error;
      if (failed || !clientsRes.data || !entriesRes.data || !invoicesRes.data) {
        setError(failed?.message ?? null);
      } else {
        setInvoiceRates(new Map(invoicesRes.data.map((i) => [i.id, i])));
        setClients(clientsRes.data);
        setEntries(entriesRes.data);
        setError(null);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [range, clientFilter]);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const byClient = useMemo(
    () =>
      [...summarizeByClient(entries, clientById, invoiceRates).entries()]
        .map(([clientId, billing]) => ({ clientId, client: clientById.get(clientId), ...billing }))
        .sort((a, b) => b.minutes - a.minutes),
    [entries, clientById, invoiceRates]
  );

  const totals = useMemo(() => {
    const sum = { billableMinutes: 0, uninvoicedMinutes: 0, billable: {} as Money, uninvoiced: {} as Money };
    for (const c of byClient) {
      sum.billableMinutes += c.billableMinutes;
      sum.uninvoicedMinutes += c.uninvoicedMinutes;
      for (const [currency, amount] of Object.entries(c.billable)) addMoney(sum.billable, currency, amount);
      for (const [currency, amount] of Object.entries(c.uninvoiced)) addMoney(sum.uninvoiced, currency, amount);
    }
    return sum;
  }, [byClient]);

  // Un cliente creado al vuelo arranca con tarifa 0: sus horas no suman plata y
  // sin aviso el total parece mal calculado.
  const withoutRate = byClient.filter(isMissingRate);

  // clientId -> day -> minutes
  const byClientDay = useMemo(() => {
    const map = new Map<string, Map<string, number>>();
    for (const e of entries) {
      let inner = map.get(e.client_id);
      if (!inner) {
        inner = new Map();
        map.set(e.client_id, inner);
      }
      inner.set(e.entry_date, (inner.get(e.entry_date) ?? 0) + e.duration_minutes);
    }
    return map;
  }, [entries]);

  const days = useMemo(() => {
    const result: string[] = [];
    let d = parseISODate(range.from);
    const end = parseISODate(range.to);
    let guard = 0;
    while (d <= end && guard < 120) {
      result.push(toISODate(d));
      d = addDays(d, 1);
      guard++;
    }
    return result;
  }, [range]);

  // Days grouped by calendar week (Monday-based), preserving order.
  const weeks = useMemo(() => {
    const result: { weekStart: string; days: string[] }[] = [];
    for (const day of days) {
      const ws = toISODate(startOfWeek(parseISODate(day)));
      const last = result[result.length - 1];
      if (last && last.weekStart === ws) last.days.push(day);
      else result.push({ weekStart: ws, days: [day] });
    }
    return result;
  }, [days]);

  const dayTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      map.set(e.entry_date, (map.get(e.entry_date) ?? 0) + e.duration_minutes);
    }
    return map;
  }, [entries]);

  const totalMinutes = entries.reduce((s, e) => s + e.duration_minutes, 0);

  const billableByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      if (e.billable) map.set(e.entry_date, (map.get(e.entry_date) ?? 0) + e.duration_minutes);
    }
    return map;
  }, [entries]);

  // Series del gráfico: un tramo por cliente (el de más horas abajo), o
  // facturable / no facturable en dos tonos de la marca, como Toggl.
  const chartSeries = useMemo<HoursSeries[]>(() => {
    if (groupBy === "billable") {
      const nonBillable = new Map<string, number>();
      for (const [day, minutes] of dayTotals) {
        const rest = minutes - (billableByDay.get(day) ?? 0);
        if (rest > 0) nonBillable.set(day, rest);
      }
      return [
        { id: "billable", name: "Facturable", color: BILLABLE_COLOR, minutesByDay: billableByDay },
        { id: "nonbillable", name: "No facturable", color: NON_BILLABLE_COLOR, minutesByDay: nonBillable },
      ].filter((s) => s.minutesByDay.size > 0);
    }
    return byClient.map(({ clientId, client }) => ({
      id: clientId,
      name: client?.name ?? "Cliente eliminado",
      color: client?.color ?? "#94a3b8",
      minutesByDay: byClientDay.get(clientId) ?? new Map(),
    }));
  }, [groupBy, byClient, byClientDay, dayTotals, billableByDay]);

  const clientWeekTotal = (clientId: string, weekDays: string[]) =>
    weekDays.reduce((s, d) => s + (byClientDay.get(clientId)?.get(d) ?? 0), 0);

  // CSV con una fila por entrada del período filtrado. Separador ";" y decimales
  // con coma: es lo que Excel/Sheets en locales latinos abren sin pelear.
  function exportCsv() {
    const decimal = (n: number) => n.toString().replace(".", ",");
    const rows: string[][] = [
      ["Fecha", "Cliente", "Descripción", "Duración", "Horas", "Facturable", "Tarifa", "Moneda", "Monto"],
    ];
    const sorted = [...entries].sort(
      (a, b) => a.entry_date.localeCompare(b.entry_date) || a.created_at.localeCompare(b.created_at)
    );
    for (const e of sorted) {
      const client = clientById.get(e.client_id);
      const rate = rateFor(e, client, invoiceRates);
      const amount = e.billable && rate ? amountFor(e.duration_minutes, rate.hourly_rate) : 0;
      rows.push([
        e.entry_date,
        client?.name ?? "Cliente eliminado",
        e.description ?? "",
        formatDuration(e.duration_minutes),
        decimal(e.duration_minutes / 60),
        e.billable ? "Sí" : "No",
        rate ? decimal(rate.hourly_rate) : "",
        rate?.currency ?? "",
        decimal(amount),
      ]);
    }
    const csv = rows
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(";"))
      .join("\r\n");
    // El BOM hace que Excel detecte UTF-8 (tildes, ñ) en vez de asumir Latin-1.
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `registruti-${range.from}-${range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Reportes</h1>

      <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["week", "Esta semana"],
              ["month", "Este mes"],
              ["lastMonth", "Mes pasado"],
              ["custom", "Personalizado"],
            ] as [Preset, string][]
          ).map(([p, label]) => (
            <button
              key={p}
              onClick={() => applyPreset(p)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                preset === p ? "bg-white shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {preset === "custom" && (
          <>
            <input
              type="date"
              value={range.from}
              onChange={(e) => setRange({ ...range, from: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <span className="text-slate-400">→</span>
            <input
              type="date"
              value={range.to}
              onChange={(e) => setRange({ ...range, to: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </>
        )}
        <select
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm sm:ml-auto sm:w-auto"
        >
          <option value="all">Todos los clientes</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          onClick={exportCsv}
          disabled={loading || !!error || entries.length === 0}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-40 sm:w-auto"
          title="Descargar las entradas del período como CSV"
        >
          Exportar CSV
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Cargando…</p>
      ) : error ? null : (
        // Con error, `entries` puede ser del período anterior: no se muestra.
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              label="Total facturable"
              className="col-span-2 sm:col-span-1"
              detail={`${formatDuration(totals.billableMinutes)} h facturables`}
            >
              <MoneyLines money={totals.billable} />
            </StatCard>
            <StatCard
              label="Pendiente de facturar"
              className="col-span-2 sm:col-span-1"
              detail={
                totals.billableMinutes > 0 && totals.uninvoicedMinutes === 0
                  ? "Todo facturado"
                  : `${formatDuration(totals.uninvoicedMinutes)} h sin invoice`
              }
            >
              <MoneyLines money={totals.uninvoiced} />
            </StatCard>
            <StatCard
              label="Horas totales"
              detail={`${entries.length} ${entries.length === 1 ? "entrada" : "entradas"}`}
            >
              {formatDuration(totalMinutes)}
            </StatCard>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Período
              </p>
              <p className="mt-1 text-sm font-medium">
                {formatShortDate(range.from)} – {formatShortDate(range.to)}
              </p>
            </div>
          </div>

          {withoutRate.length > 0 && (
            <p className="mb-6 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">
              {withoutRate.length === 1
                ? `${withoutRate[0].client?.name} no tiene tarifa y sus horas no suman en los montos. `
                : `${withoutRate.length} clientes no tienen tarifa y sus horas no suman en los montos. `}
              <Link href="/clients" className="font-medium underline">
                Cargar tarifa
              </Link>
            </p>
          )}

          {days.length <= 62 && totalMinutes > 0 && (
            <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Horas por día
                </p>
                <div
                  className="flex gap-1 rounded-lg bg-slate-100 p-0.5 text-xs"
                  role="group"
                  aria-label="Agrupar barras por"
                >
                  {(
                    [
                      ["client", "Por cliente"],
                      ["billable", "Facturable"],
                    ] as [GroupBy, string][]
                  ).map(([g, label]) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGroupBy(g)}
                      aria-pressed={groupBy === g}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        groupBy === g ? "bg-white shadow-sm" : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <HoursChart
                days={days}
                series={chartSeries}
                billableByDay={groupBy === "client" ? billableByDay : undefined}
              />
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5">
                {chartSeries.map((s) => {
                  const minutes = [...s.minutesByDay.values()].reduce((a, b) => a + b, 0);
                  return (
                    <span key={s.id} className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.name}
                      <span className="tabular-nums text-slate-400">{formatDuration(minutes)}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {byClient.length > 0 && days.length <= 70 && (
            <div className="mb-6 rounded-xl border border-slate-200 bg-white shadow-sm">
              <p className="px-4 pt-4 text-xs font-medium uppercase tracking-wide text-slate-500">
                Detalle por cliente, día y semana
              </p>
              <div className="overflow-x-auto p-4">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 bg-white px-2 py-1.5 text-left font-medium text-slate-500">
                        Cliente
                      </th>
                      {weeks.map((week) => (
                        <th
                          key={week.weekStart}
                          colSpan={week.days.length + 1}
                          className="border-l border-slate-200 px-2 py-1.5 text-left font-medium text-slate-500"
                        >
                          Semana del {formatShortDate(week.days[0]).slice(0, 5)}
                        </th>
                      ))}
                      <th className="border-l border-slate-200 px-2 py-1.5 text-right font-semibold text-slate-700">
                        Total
                      </th>
                    </tr>
                    <tr className="border-b border-slate-200">
                      <th className="sticky left-0 z-10 bg-white" />
                      {weeks.map((week) => (
                        <WeekDayHeaders key={week.weekStart} days={week.days} />
                      ))}
                      <th className="border-l border-slate-200" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {byClient.map(({ clientId, client, minutes }) => (
                      <tr key={clientId}>
                        <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-2 py-1.5 font-medium">
                          <span className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: client?.color ?? "#94a3b8" }}
                            />
                            {client?.name ?? "Cliente eliminado"}
                          </span>
                        </td>
                        {weeks.map((week) => (
                          <WeekCells
                            key={week.weekStart}
                            days={week.days}
                            minutesForDay={(d) => byClientDay.get(clientId)?.get(d) ?? 0}
                            weekTotal={clientWeekTotal(clientId, week.days)}
                          />
                        ))}
                        <td className="border-l border-slate-200 px-2 py-1.5 text-right font-mono font-semibold">
                          {formatDuration(minutes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 font-semibold">
                      <td className="sticky left-0 z-10 bg-white px-2 py-1.5">Total</td>
                      {weeks.map((week) => (
                        <WeekCells
                          key={week.weekStart}
                          days={week.days}
                          minutesForDay={(d) => dayTotals.get(d) ?? 0}
                          weekTotal={week.days.reduce((s, d) => s + (dayTotals.get(d) ?? 0), 0)}
                          bold
                        />
                      ))}
                      <td className="border-l border-slate-200 px-2 py-1.5 text-right font-mono">
                        {formatDuration(totalMinutes)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Mobile: tarjetas por cliente */}
          <div className="space-y-3 md:hidden">
            {byClient.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-400 shadow-sm">
                No hay horas registradas en este período.
              </p>
            ) : (
              byClient.map((row) => (
                <div
                  key={row.clientId}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2 font-medium">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: row.client?.color ?? "#94a3b8" }}
                      />
                      <span className="truncate">{row.client?.name ?? "Cliente eliminado"}</span>
                    </span>
                    <span className="shrink-0 text-right font-semibold">
                      <ClientMoney row={row} field="billable" />
                    </span>
                  </div>
                  <div className="mt-2 flex gap-4 text-xs text-slate-500">
                    <span>
                      Horas <span className="font-mono text-slate-700">{formatDuration(row.minutes)}</span>
                    </span>
                    <span>
                      Facturables{" "}
                      <span className="font-mono text-slate-700">
                        {formatDuration(row.billableMinutes)}
                      </span>
                    </span>
                  </div>
                  <div className="mt-2 flex justify-between gap-3 border-t border-slate-100 pt-2 text-xs text-slate-500">
                    <span>Pendiente de facturar</span>
                    <span className="text-right font-medium text-slate-700">
                      <ClientMoney row={row} field="uninvoiced" />
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop: tabla */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Horas</th>
                  <th className="px-4 py-3">Horas facturables</th>
                  <th className="px-4 py-3 text-right">Monto facturable</th>
                  <th className="px-4 py-3 text-right">Pendiente de facturar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {byClient.map((row) => (
                  <tr key={row.clientId}>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2 font-medium">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: row.client?.color ?? "#94a3b8" }}
                        />
                        {row.client?.name ?? "Cliente eliminado"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">{formatDuration(row.minutes)}</td>
                    <td className="px-4 py-3 font-mono">{formatDuration(row.billableMinutes)}</td>
                    <td className="px-4 py-3 text-right font-medium">
                      <ClientMoney row={row} field="billable" />
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      <ClientMoney row={row} field="uninvoiced" />
                    </td>
                  </tr>
                ))}
                {byClient.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No hay horas registradas en este período.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

type ClientRow = ClientBilling & { client: Client | undefined };

/** Tiene horas por facturar y ninguna tarifa con la que valorizarlas. */
function isMissingRate({ client, uninvoicedMinutes }: ClientRow): boolean {
  return !!client && client.hourly_rate <= 0 && uninvoicedMinutes > 0;
}

function StatCard({
  label,
  detail,
  className = "",
  children,
}: {
  label: string;
  detail: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mt-1 text-2xl font-semibold">{children}</div>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}

/** Un renglón por moneda: nunca se suman entre sí. Los ceros no se muestran. */
function MoneyLines({ money }: { money: Money }) {
  const lines = Object.entries(money).filter(([, amount]) => amount !== 0);
  if (lines.length === 0) return <>—</>;
  return (
    <>
      {lines
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, amount]) => (
          <span key={currency} className="block whitespace-nowrap tabular-nums">
            {formatMoney(amount, currency)}
          </span>
        ))}
    </>
  );
}

function ClientMoney({ row, field }: { row: ClientRow; field: "billable" | "uninvoiced" }) {
  const hasMoney = Object.values(row[field]).some((amount) => amount !== 0);
  if (!hasMoney && isMissingRate(row)) {
    return <span className="font-normal text-amber-700">Sin tarifa</span>;
  }
  return <MoneyLines money={row[field]} />;
}

function WeekDayHeaders({ days }: { days: string[] }) {
  return (
    <>
      {days.map((day, i) => {
        const d = parseISODate(day);
        const weekend = d.getDay() === 0 || d.getDay() === 6;
        return (
          <th
            key={day}
            className={`px-2 py-1.5 text-right font-normal ${
              i === 0 ? "border-l border-slate-200" : ""
            } ${weekend ? "text-slate-300" : "text-slate-400"}`}
          >
            {DAY_ABBREV[d.getDay()][0]} {d.getDate()}
          </th>
        );
      })}
      <th className="px-2 py-1.5 text-right font-medium text-slate-500">Sem.</th>
    </>
  );
}

function WeekCells({
  days,
  minutesForDay,
  weekTotal,
  bold,
}: {
  days: string[];
  minutesForDay: (day: string) => number;
  weekTotal: number;
  bold?: boolean;
}) {
  return (
    <>
      {days.map((day, i) => {
        const minutes = minutesForDay(day);
        return (
          <td
            key={day}
            className={`px-2 py-1.5 text-right font-mono ${
              i === 0 ? "border-l border-slate-200" : ""
            } ${minutes === 0 ? "text-slate-300" : ""}`}
          >
            {minutes > 0 ? formatDuration(minutes) : "·"}
          </td>
        );
      })}
      <td
        className={`bg-slate-50 px-2 py-1.5 text-right font-mono ${
          bold ? "" : "font-medium"
        } ${weekTotal === 0 ? "text-slate-300" : ""}`}
      >
        {weekTotal > 0 ? formatDuration(weekTotal) : "·"}
      </td>
    </>
  );
}
