"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { capture } from "@/lib/analytics";
import {
  CALCULATOR_CURRENCIES,
  findCalculatorCurrency,
  formatMoney,
} from "@/lib/calculatorCurrencies";

/**
 * Calculadora de horas trabajadas.
 *
 * Por cada día de la semana: hora de entrada, hora de salida y minutos de
 * descanso. Devuelve las horas de cada día y el total semanal en hh:mm y en
 * decimal (que es lo que se multiplica por la tarifa), y si la persona carga
 * su tarifa, cuánto tiene que cobrar. Los valores por defecto (lunes a
 * viernes de 9:00 a 17:30 con 45 minutos de descanso) ya dan un resultado, así
 * que la página sirve sin tocar nada y el HTML se prerenderiza con él.
 *
 * Corre entera en el navegador: no se envía ni se guarda nada.
 */

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

interface DayInput {
  /** "HH:MM" o vacío. */
  start: string;
  /** "HH:MM" o vacío. */
  end: string;
  /** Minutos de descanso que no se cuentan como trabajo. */
  breakMinutes: number;
}

const WORKDAY: DayInput = { start: "09:00", end: "17:30", breakMinutes: 45 };
const REST_DAY: DayInput = { start: "", end: "", breakMinutes: 0 };
const DEFAULT_DAYS: DayInput[] = [WORKDAY, WORKDAY, WORKDAY, WORKDAY, WORKDAY, REST_DAY, REST_DAY];

function toMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** Minutos trabajados en un día: salida − entrada − descanso. */
export function workedMinutes(day: DayInput, roundTo15: boolean): number {
  const start = toMinutes(day.start);
  const end = toMinutes(day.end);
  if (start === null || end === null) return 0;
  // Un turno que termina después de medianoche (22:00 a 02:00) sigue siendo
  // un turno: si la salida es "menor" que la entrada, pasó al día siguiente.
  let span = end - start;
  if (span < 0) span += 24 * 60;
  const net = Math.max(0, span - Math.max(0, Math.floor(day.breakMinutes) || 0));
  // Bloques de 15 minutos: el estándar con el que facturan estudios,
  // consultoras y la mayoría de los freelancers (y el que usa Registruti).
  return roundTo15 ? Math.round(net / 15) * 15 : net;
}

/** 465 → "7:45". */
export function formatHoursMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

/** 465 → "7,75" (en el locale de la moneda elegida). */
export function formatDecimalHours(minutes: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(minutes / 60);
}

/**
 * Las horas en decimal se muestran siempre con coma ("38,75"), como el resto
 * del texto de la página y la tabla de conversión. No son un monto: no tienen
 * por qué cambiar de separador cuando se elige otra moneda (con USD, el
 * locale en-US las mostraba como "38.75").
 */
const HOURS_LOCALE = "es-AR";

const inputClass =
  "w-full min-h-11 scroll-mt-40 rounded-lg border border-slate-300 px-2.5 py-2 text-base tabular-nums shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 md:min-h-0 md:scroll-mt-0 md:text-sm";

const fieldLabelClass = "mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500";

/**
 * En mobile los botones de la barra tienen que medir al menos 44px. Desde
 * `md` vuelven al tamaño de siempre: la tabla de escritorio no se toca.
 */
const toolButtonClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-center text-sm font-medium leading-snug text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 sm:w-auto md:min-h-0 md:w-auto md:py-1.5 md:text-xs";

type RepeatNotice = { tone: "ok" | "incomplete"; text: string };

function parseBreakMinutes(raw: string): number | null {
  // Number("") es 0, no NaN: vaciar el campo para retipearlo no tiene que
  // clavarlo en cero.
  if (raw.trim() === "") return null;
  const next = Number(raw);
  if (Number.isNaN(next)) return null;
  return Math.min(720, Math.max(0, next));
}

export default function HoursCalculator() {
  const [days, setDays] = useState<DayInput[]>(DEFAULT_DAYS);
  const [roundTo15, setRoundTo15] = useState(false);
  const [rate, setRate] = useState<number>(0);
  const [currency, setCurrency] = useState<string>("USD");
  const [notice, setNotice] = useState<RepeatNotice | null>(null);
  const [flashWeekdays, setFlashWeekdays] = useState(false);
  const noticeTimer = useRef<number | null>(null);
  const dayCompleteRef = useRef<boolean[] | null>(null);

  const selected = findCalculatorCurrency(currency);

  const perDay = useMemo(() => days.map((day) => workedMinutes(day, roundTo15)), [days, roundTo15]);
  const totalMinutes = perDay.reduce((sum, m) => sum + m, 0);
  const workedDays = perDay.filter((m) => m > 0).length;
  const averageMinutes = workedDays ? Math.round(totalMinutes / workedDays) : 0;
  const amount = rate > 0 ? (totalMinutes / 60) * rate : 0;

  useEffect(() => {
    const complete = days.map(
      (day) => toMinutes(day.start) !== null && toMinutes(day.end) !== null
    );
    const previous = dayCompleteRef.current;
    if (previous) {
      complete.forEach((isComplete, index) => {
        if (isComplete && !previous[index]) {
          // Solo el nombre del día: los horarios no salen del navegador.
          capture("hours_calculator_day_filled", { day: DAYS[index] });
        }
      });
    }
    dayCompleteRef.current = complete;
  }, [days]);

  useEffect(
    () => () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    },
    []
  );

  function updateDay(index: number, patch: Partial<DayInput>) {
    setDays((current) => current.map((day, i) => (i === index ? { ...day, ...patch } : day)));
  }

  function showNotice(next: RepeatNotice) {
    setNotice(next);
    setFlashWeekdays(next.tone === "ok");
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => {
      setNotice(null);
      setFlashWeekdays(false);
    }, 4000);
  }

  function copyMondayToWeekdays() {
    const monday = days[0];
    if (toMinutes(monday.start) === null || toMinutes(monday.end) === null) {
      capture("hours_calculator_repeat_clicked", { result: "monday_incomplete" });
      showNotice({
        tone: "incomplete",
        text: "Completá la entrada y la salida del lunes, y volvé a tocar.",
      });
      return;
    }
    capture("hours_calculator_repeat_clicked", { result: "copied" });
    setDays((current) => current.map((day, i) => (i >= 1 && i <= 4 ? { ...current[0] } : day)));
    showNotice({ tone: "ok", text: "Listo, copiado de martes a viernes." });
  }

  function clearAll() {
    setDays(DAYS.map(() => ({ ...REST_DAY })));
    setNotice(null);
    setFlashWeekdays(false);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
  }

  function onBreakChange(index: number, raw: string) {
    const next = parseBreakMinutes(raw);
    if (next === null) return;
    updateDay(index, { breakMinutes: next });
  }

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        {/* Entradas */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-700">
              Entrada, salida y descanso de cada día
            </p>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
              <button type="button" onClick={copyMondayToWeekdays} className={toolButtonClass}>
                Repetir el lunes de martes a viernes
              </button>
              <button type="button" onClick={clearAll} className={toolButtonClass}>
                Vaciar
              </button>
            </div>
          </div>

          <p
            role="status"
            aria-live="polite"
            className={
              notice
                ? `mt-3 rounded-lg px-3 py-2.5 text-sm ${
                    notice.tone === "ok" ? "bg-indigo-50 text-indigo-800" : "bg-amber-50 text-amber-950"
                  }`
                : "sr-only"
            }
          >
            {notice?.text ?? ""}
          </p>

          {/*
            En el flujo, no fija al fondo: una barra inferior en 390×844 tapaba
            la entrada del lunes entero. Se pega debajo del header mientras se
            recorren los días y se va con la columna al llegar al resultado.
          */}
          {totalMinutes > 0 ? (
            <div
              data-hours-summary
              className="sticky top-16 z-30 -mx-6 mt-4 flex items-center gap-3 border-y border-slate-200 bg-white/95 px-4 py-2 shadow-sm backdrop-blur-md sm:-mx-8 lg:hidden"
            >
              <p className="shrink-0 text-lg font-bold leading-none tabular-nums text-slate-900">
                <span className="mb-0.5 block text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Semana
                </span>
                {formatHoursMinutes(totalMinutes)}
              </p>
              <Link
                href="/login"
                onClick={() => capture("hours_calculator_cta_clicked", { placement: "sticky" })}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-3 py-2 text-center text-sm font-semibold leading-tight text-white shadow-sm"
              >
                Guardar mis horas por cliente, gratis
              </Link>
            </div>
          ) : null}

          {/*
            En el teléfono la tabla de 520px vivía en un overflow-x-auto. Ese
            contenedor se vuelve scroller en los dos ejes, así que un swipe
            vertical que empieza sobre el nombre del día no mueve la página, y
            el nombre (texto pelado) no hace nada al tocarlo. Por eso abajo de
            `md` cada día es una tarjeta, con el nombre asociado a la entrada.
            La tabla queda para escritorio, sin min-width ni scroll horizontal.
          */}
          <ul className="mt-4 space-y-3 md:hidden">
            {DAYS.map((label, i) => {
              const day = days[i];
              const entradaId = `horas-entrada-${i}`;
              const salidaId = `horas-salida-${i}`;
              const flashed = flashWeekdays && i >= 1 && i <= 4;
              return (
                <li
                  key={label}
                  className={`rounded-2xl border px-3 py-3 transition-colors duration-500 ${
                    flashed ? "border-indigo-400 bg-indigo-100" : "border-slate-200 bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor={entradaId}
                      className="flex min-h-11 flex-1 items-center text-base font-semibold text-slate-800"
                    >
                      {label}
                    </label>
                    <span className="text-base font-semibold tabular-nums text-slate-900">
                      {perDay[i] > 0 ? formatHoursMinutes(perDay[i]) : "—"}
                    </span>
                  </div>
                  <div className="mt-1 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor={entradaId} className={fieldLabelClass}>
                        Entrada
                      </label>
                      <input
                        id={entradaId}
                        type="time"
                        aria-label={`${label}: hora de entrada`}
                        value={day.start}
                        onChange={(e) => updateDay(i, { start: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={salidaId} className={fieldLabelClass}>
                        Salida
                      </label>
                      <input
                        id={salidaId}
                        type="time"
                        aria-label={`${label}: hora de salida`}
                        value={day.end}
                        onChange={(e) => updateDay(i, { end: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div className="mt-3 min-w-0">
                    <span className={fieldLabelClass}>Descanso</span>
                    <span className="flex items-center gap-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        aria-label={`${label}: minutos de descanso`}
                        value={day.breakMinutes}
                        min={0}
                        max={720}
                        step={5}
                        onChange={(e) => onBreakChange(i, e.target.value)}
                        className={`${inputClass} min-w-0 flex-1`}
                      />
                      <span className="text-sm text-slate-500" aria-hidden>
                        min
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 hidden md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="pb-2 pr-3 font-medium">Día</th>
                  <th className="pb-2 pr-3 font-medium">Entrada</th>
                  <th className="pb-2 pr-3 font-medium">Salida</th>
                  <th className="pb-2 pr-3 font-medium">Descanso</th>
                  <th className="pb-2 text-right font-medium">Horas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DAYS.map((label, i) => {
                  const day = days[i];
                  const flashed = flashWeekdays && i >= 1 && i <= 4;
                  // El fondo va en las celdas: con border-collapse el del <tr>
                  // no se pinta, y el flash de "copiado" no se vería.
                  const flashCell = flashed ? "bg-indigo-100" : "";
                  return (
                    <tr key={label}>
                      <td className={`py-2 pr-3 font-medium text-slate-700 transition-colors duration-500 ${flashCell}`}>
                        {label}
                      </td>
                      <td className={`py-2 pr-3 transition-colors duration-500 ${flashCell}`}>
                        <input
                          type="time"
                          aria-label={`${label}: hora de entrada`}
                          value={day.start}
                          onChange={(e) => updateDay(i, { start: e.target.value })}
                          className={inputClass}
                        />
                      </td>
                      <td className={`py-2 pr-3 transition-colors duration-500 ${flashCell}`}>
                        <input
                          type="time"
                          aria-label={`${label}: hora de salida`}
                          value={day.end}
                          onChange={(e) => updateDay(i, { end: e.target.value })}
                          className={inputClass}
                        />
                      </td>
                      <td className={`py-2 pr-3 transition-colors duration-500 ${flashCell}`}>
                        <span className="flex items-center gap-1.5">
                          <input
                            type="number"
                            inputMode="numeric"
                            aria-label={`${label}: minutos de descanso`}
                            value={day.breakMinutes}
                            min={0}
                            max={720}
                            step={5}
                            onChange={(e) => onBreakChange(i, e.target.value)}
                            className={`${inputClass} w-20`}
                          />
                          <span className="text-xs text-slate-500" aria-hidden>
                            min
                          </span>
                        </span>
                      </td>
                      <td
                        className={`py-2 text-right font-semibold tabular-nums text-slate-900 transition-colors duration-500 ${flashCell}`}
                      >
                        {perDay[i] > 0 ? formatHoursMinutes(perDay[i]) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <label className="mt-5 flex items-start gap-3 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={roundTo15}
              onChange={(e) => setRoundTo15(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 md:h-4 md:w-4"
            />
            <span>
              Redondear cada día a bloques de 15 minutos.{" "}
              <span className="text-slate-500">
                Es como facturan estudios, consultoras y la mayoría de los freelancers: una
                llamada de 20 minutos se cobra como 0:15 o 0:30, nunca al minuto.
              </span>
            </span>
          </label>
        </div>

        {/* Resultado */}
        <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-500 p-6 text-white">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-100">
            Horas trabajadas en la semana
          </p>
          <p className="mt-2 text-4xl font-bold tabular-nums">{formatHoursMinutes(totalMinutes)}</p>
          <p className="mt-1 text-sm text-indigo-100">
            {formatDecimalHours(totalMinutes, HOURS_LOCALE)} horas en decimal
          </p>

          <dl className="mt-6 space-y-3 border-t border-white/20 pt-5 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-indigo-100">Días trabajados</dt>
              <dd className="font-semibold tabular-nums">{workedDays}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-indigo-100">Promedio por día</dt>
              <dd className="font-semibold tabular-nums">
                {workedDays ? formatHoursMinutes(averageMinutes) : "—"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-indigo-100">Proyección mensual (× 4,33)</dt>
              <dd className="font-semibold tabular-nums">
                {formatHoursMinutes(Math.round(totalMinutes * 4.33))}
              </dd>
            </div>
          </dl>

          <div className="mt-6 rounded-xl bg-white/10 p-4 text-sm">
            <p className="font-semibold">¿Cuánto cobrar por estas horas?</p>
            <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
              <label className="block">
                <span className="sr-only">Tarifa por hora</span>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="Tarifa por hora"
                  value={rate || ""}
                  min={0}
                  step={1}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setRate(Number.isNaN(next) || next < 0 ? 0 : next);
                  }}
                  className="w-full min-h-11 rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-base tabular-nums text-white placeholder:text-indigo-200 focus:border-white focus:outline-none md:min-h-0 md:text-sm"
                />
              </label>
              <label className="block">
                <span className="sr-only">Moneda</span>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="min-h-11 rounded-lg border border-white/30 bg-white/10 px-2 py-2 text-base text-white focus:border-white focus:outline-none md:min-h-0 md:text-sm [&>option]:text-slate-900"
                >
                  {CALCULATOR_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {rate > 0 ? (
              <p className="mt-3 text-indigo-100">
                Total a cobrar:{" "}
                <strong className="text-lg text-white tabular-nums">
                  {formatMoney(amount, selected.code, selected.locale)}
                </strong>
              </p>
            ) : (
              <p className="mt-3 text-indigo-100">
                ¿No sabés tu tarifa?{" "}
                <Link href="/cuanto-cobrar-por-hora" className="font-medium text-white underline">
                  Calculala acá
                </Link>
                .
              </p>
            )}
          </div>

          {/* La cuenta de una semana es el momento en que la persona ve el
              problema: la semana que viene hay que volver a hacerla. */}
          <Link
            href="/login"
            onClick={() => capture("hours_calculator_cta_clicked")}
            className="mt-6 flex min-h-11 items-center justify-center rounded-xl bg-white px-5 py-3 text-center text-sm font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
          >
            Guardar mis horas por cliente, gratis
          </Link>
          <p className="mt-2 text-center text-xs text-indigo-100">
            Registruti suma tus horas por cliente, con su tarifa, y arma el invoice del mes.
          </p>
        </div>
      </div>

      <p className="mt-6 text-xs text-slate-500">
        La calculadora corre entera en tu navegador: no se envía ni se guarda ninguno de estos
        datos.
      </p>
    </div>
  );
}
