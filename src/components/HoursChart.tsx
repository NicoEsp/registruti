"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { DAY_ABBREV, formatDayLabel, formatDuration, parseISODate } from "@/lib/format";

export type HoursSeries = {
  id: string;
  name: string;
  color: string;
  minutesByDay: Map<string, number>;
};

// Pasos posibles del eje Y, en horas. Se elige el menor que deje como mucho
// cuatro líneas de grilla, así la escala siempre cae en números redondos.
const HOUR_STEPS = [1, 2, 3, 4, 6, 8, 12, 24];
const MAX_TICKS = 4;

function niceScale(maxMinutes: number): { top: number; ticks: number[] } {
  const maxHours = Math.max(1, maxMinutes / 60);
  const step = HOUR_STEPS.find((s) => maxHours / s <= MAX_TICKS) ?? Math.ceil(maxHours / MAX_TICKS);
  const topHours = Math.ceil(maxHours / step) * step;
  const ticks: number[] = [];
  for (let h = step; h <= topHours; h += step) ticks.push(h * 60);
  return { top: topHours * 60, ticks };
}

/**
 * Barras apiladas de horas por día. Cada serie (cliente, o facturable / no
 * facturable) es un tramo; el primero de `series` va abajo. El tooltip de cada
 * día repite todos los valores, que también están en la tabla de detalle.
 */
export default function HoursChart({
  days,
  series,
  billableByDay,
}: {
  days: string[];
  series: HoursSeries[];
  /** Si se pasa, el tooltip suma una línea con lo facturable del día. */
  billableByDay?: Map<string, number>;
}) {
  const [active, setActive] = useState<number | null>(null);

  const totals = useMemo(
    () => days.map((d) => series.reduce((s, ser) => s + (ser.minutesByDay.get(d) ?? 0), 0)),
    [days, series]
  );
  const { top, ticks } = useMemo(() => niceScale(Math.max(0, ...totals)), [totals]);

  // Con pocos días (una semana) entra el total arriba de cada barra y el nombre
  // del día abajo. Con un mes, solo el número; en mobile, solo los lunes.
  const compact = days.length > 14;
  const sparse = days.length > 31;
  const showTotals = !compact;

  const activeDay = active !== null ? days[active] : null;
  const activeTotal = active !== null ? totals[active] : 0;

  return (
    <div className="relative select-none">
      <div className="relative h-48 pl-9 pt-5" onMouseLeave={() => setActive(null)}>
        <div className="relative h-full">
          {/* Grilla: línea base más marcada, el resto apenas visible. */}
          <div className="absolute inset-x-0 bottom-0 border-t border-slate-300" />
          <span className="absolute -left-9 bottom-0 w-7 translate-y-1/2 text-right text-[11px] tabular-nums text-slate-400">
            0
          </span>
          {ticks.map((t) => (
            <div
              key={t}
              className="absolute inset-x-0 border-t border-slate-100"
              style={{ bottom: `${(t / top) * 100}%` }}
            >
              <span className="absolute -left-9 w-7 -translate-y-1/2 text-right text-[11px] tabular-nums text-slate-400">
                {t / 60}h
              </span>
            </div>
          ))}

          <div className="absolute inset-0 flex">
            {days.map((day, i) => {
              const total = totals[i];
              const isActive = active === i;
              const segments = series
                .map((s) => ({ s, minutes: s.minutesByDay.get(day) ?? 0 }))
                .filter((x) => x.minutes > 0);
              // Alto de la barra: proporcional, pero con lugar para el mínimo de
              // cada tramo. El total se ubica con este mismo valor.
              const minBarPx = Math.max(4, segments.length * 4);
              const barHeight = `max(${(total / top) * 100}%, ${minBarPx}px)`;
              return (
                <button
                  key={day}
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(i)}
                  aria-label={dayLabel(day, total, segments, billableByDay)}
                  className={`relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center rounded-t-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-300 ${
                    isActive ? "bg-slate-100" : ""
                  }`}
                >
                  {total > 0 && (
                    <div
                      className="flex w-[64%] max-w-7 flex-col-reverse overflow-hidden rounded-t"
                      style={{ height: barHeight }}
                    >
                      {segments.map(({ s, minutes }, j) => (
                        <div
                          key={s.id}
                          className="w-full"
                          style={{
                            // flex-grow reparte la altura por minutos después de
                            // reservar el mínimo de cada tramo, así ninguno queda
                            // afuera de la barra (y recortado) por chico que sea.
                            flex: `${minutes} 1 0px`,
                            minHeight: j > 0 ? 4 : 2,
                            backgroundColor: s.color,
                            // Separación de 2px entre tramos: el padding queda
                            // transparente y deja ver el fondo (o el resaltado).
                            paddingBottom: j > 0 ? 2 : undefined,
                            backgroundClip: "content-box",
                          }}
                        />
                      ))}
                    </div>
                  )}
                  {showTotals && total > 0 && (
                    <span
                      className="pointer-events-none absolute inset-x-0 text-center text-[11px] font-medium tabular-nums text-slate-600"
                      style={{ bottom: `calc(${barHeight} + 4px)` }}
                    >
                      {formatDuration(total)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Eje X */}
      <div className="mt-1.5 flex pl-9">
        {days.map((day) => {
          const d = parseISODate(day);
          const weekend = d.getDay() === 0 || d.getDay() === 6;
          const monday = d.getDay() === 1;
          const tone = weekend ? "text-slate-300" : "text-slate-400";
          if (!compact) {
            return (
              <div key={day} className={`min-w-0 flex-1 text-center text-[11px] leading-tight ${tone}`}>
                <div>{DAY_ABBREV[d.getDay()]}</div>
                <div className="tabular-nums">{d.getDate()}</div>
              </div>
            );
          }
          const visibility = sparse
            ? monday
              ? ""
              : "invisible"
            : monday
              ? ""
              : "invisible sm:visible";
          return (
            <div
              key={day}
              className={`min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[11px] tabular-nums ${tone} ${visibility}`}
            >
              {sparse ? `${d.getDate()}/${d.getMonth() + 1}` : d.getDate()}
            </div>
          );
        })}
      </div>

      {activeDay && active !== null && (
        <Tooltip
          day={activeDay}
          total={activeTotal}
          series={series}
          billable={billableByDay ? (billableByDay.get(activeDay) ?? 0) : undefined}
          // Del lado contrario a la barra, para no taparla.
          side={active < days.length / 2 ? "right" : "left"}
          anchorPct={((active + 0.5) / days.length) * 100}
        />
      )}
    </div>
  );
}

// El tooltip es aria-hidden: el nombre accesible de cada día lleva lo mismo.
function dayLabel(
  day: string,
  total: number,
  segments: { s: HoursSeries; minutes: number }[],
  billableByDay?: Map<string, number>
): string {
  const head = `${formatDayLabel(day)}: ${formatDuration(total)} h`;
  if (total === 0) return `${head}, sin horas`;
  const pct = (m: number) => `${Math.round((m / total) * 100)}%`;
  const parts = [...segments]
    .sort((a, b) => b.minutes - a.minutes)
    .map((x) => `${x.s.name} ${formatDuration(x.minutes)} (${pct(x.minutes)})`);
  if (billableByDay) {
    const billable = billableByDay.get(day) ?? 0;
    parts.push(`facturable ${formatDuration(billable)} (${pct(billable)})`);
  }
  return `${head}. ${parts.join(", ")}`;
}

function Tooltip({
  day,
  total,
  series,
  billable,
  side,
  anchorPct,
}: {
  day: string;
  total: number;
  series: HoursSeries[];
  billable?: number;
  side: "left" | "right";
  anchorPct: number;
}) {
  const rows = series
    .map((s) => ({ s, minutes: s.minutesByDay.get(day) ?? 0 }))
    .filter((x) => x.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
  const pct = (m: number) => `${Math.round((m / total) * 100)}%`;

  return (
    // En mobile va centrado debajo del gráfico, así no tapa la barra tocada.
    // Desde sm, al costado de la barra.
    <div
      className="pointer-events-none absolute inset-x-0 top-full z-20 mt-2 sm:top-0 sm:mt-0 sm:pl-9"
      aria-hidden
    >
      <div className="relative">
        <div
          className="absolute left-1/2 w-max min-w-44 max-w-64 -translate-x-1/2 rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg sm:right-[var(--tt-right)] sm:left-[var(--tt-left)] sm:translate-x-0"
          style={
            {
              "--tt-left": side === "right" ? `calc(${anchorPct}% + 22px)` : "auto",
              "--tt-right": side === "left" ? `calc(${100 - anchorPct}% + 22px)` : "auto",
            } as CSSProperties
          }
        >
          <p className="font-semibold text-slate-800">{formatDayLabel(day)}</p>
          {total === 0 ? (
            <p className="mt-1 text-slate-400">Sin horas</p>
          ) : (
            <table className="mt-2 w-full border-collapse">
              <tbody>
                <tr>
                  <td className="pb-1.5 pr-4 text-slate-500">Total</td>
                  <td className="pb-1.5 text-right font-semibold tabular-nums text-slate-900">
                    {formatDuration(total)}
                  </td>
                  <td />
                </tr>
                {rows.map(({ s, minutes }) => (
                  <tr key={s.id}>
                    <td className="py-0.5 pr-4 text-slate-600">
                      <span className="flex items-center gap-2">
                        <span
                          className="h-0.5 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                        <span className="truncate">{s.name}</span>
                      </span>
                    </td>
                    <td className="py-0.5 text-right font-medium tabular-nums text-slate-900">
                      {formatDuration(minutes)}
                    </td>
                    <td className="py-0.5 pl-3 text-right tabular-nums text-slate-400">
                      {pct(minutes)}
                    </td>
                  </tr>
                ))}
                {billable !== undefined && (
                  <tr className="border-t border-slate-100">
                    <td className="pt-1.5 pr-4 text-slate-500">Facturable</td>
                    <td className="pt-1.5 text-right font-medium tabular-nums text-slate-900">
                      {formatDuration(billable)}
                    </td>
                    <td className="pt-1.5 pl-3 text-right tabular-nums text-slate-400">
                      {pct(billable)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
