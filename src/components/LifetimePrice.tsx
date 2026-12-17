"use client";

import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  createContext,
  type ReactNode,
} from "react";
import { capture } from "@/lib/analytics";
import {
  LIFETIME_PRICE_CHARGE_NOTE,
  lifetimeAmount,
  type PriceCurrency,
} from "@/lib/plan";

const STORAGE_KEY = "registruti-price-currency";

type Decision = { currency: PriceCurrency; country: string };

let decisionPromise: Promise<Decision> | null = null;
let autoCaptured = false;
/** Elección de esta visita, aunque localStorage no haya podido guardarla. */
let manualChoice: PriceCurrency | null = null;

function readSaved(): PriceCurrency | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "ARS" || value === "USD" ? value : null;
  } catch {
    return null;
  }
}

function writeSaved(currency: PriceCurrency) {
  try {
    localStorage.setItem(STORAGE_KEY, currency);
  } catch {
    // Sin storage (modo privado) la elección vale solo para esta vista.
  }
}

function pageSource(): string {
  const path = window.location.pathname;
  if (path === "/") return "home";
  return path.replace(/^\//, "") || "home";
}

function decideFromGeo(): Promise<Decision> {
  if (!decisionPromise) {
    decisionPromise = fetch("/api/geo", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { country: null }))
      .then((body: { country?: unknown }) => {
        const raw = typeof body.country === "string" ? body.country.trim().toUpperCase() : "";
        const country = raw || null;
        const currency: PriceCurrency = country && country !== "AR" ? "USD" : "ARS";
        return { currency, country: country ?? "unknown" };
      })
      .catch(() => ({ currency: "ARS" as const, country: "unknown" }));
  }
  return decisionPromise;
}

const PriceCurrencyContext = createContext<{
  currency: PriceCurrency;
  choose: (next: PriceCurrency) => void;
}>({
  currency: "ARS",
  choose: () => {},
});

/**
 * Moneda del precio del Lifetime. El primer render es siempre ARS, igual que
 * el HTML estático. Recién después se aplica lo guardado o el país.
 */
export function PriceCurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrency] = useState<PriceCurrency>("ARS");
  const currencyRef = useRef<PriceCurrency>("ARS");

  useEffect(() => {
    let cancelled = false;
    const saved = readSaved();
    if (saved) {
      currencyRef.current = saved;
      setCurrency(saved);
      return;
    }
    decideFromGeo().then((decision) => {
      if (cancelled || manualChoice || readSaved()) return;
      currencyRef.current = decision.currency;
      setCurrency(decision.currency);
      if (!autoCaptured) {
        autoCaptured = true;
        capture("price_currency_auto", {
          country: decision.country,
          currency: decision.currency,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const choose = useCallback((next: PriceCurrency) => {
    const changed = currencyRef.current !== next;
    manualChoice = next;
    writeSaved(next);
    if (!changed) return;
    currencyRef.current = next;
    setCurrency(next);
    capture("price_currency_toggled", { currency: next, source: pageSource() });
  }, []);

  return (
    <PriceCurrencyContext.Provider value={{ currency, choose }}>
      {children}
    </PriceCurrencyContext.Provider>
  );
}

export function usePriceCurrency(): PriceCurrency {
  return useContext(PriceCurrencyContext).currency;
}

function CurrencyToggle({ currency, onChoose }: { currency: PriceCurrency; onChoose: (next: PriceCurrency) => void }) {
  return (
    <div
      role="group"
      aria-label="Moneda del precio"
      className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium"
    >
      {(["ARS", "USD"] as const).map((option) => {
        const selected = currency === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            onClick={() => onChoose(option)}
            className={`rounded-md px-2 py-0.5 ${
              selected ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

function ChargeNote({ currency }: { currency: PriceCurrency }) {
  const visible = currency === "USD";
  return (
    <p
      className={`mt-1 text-xs leading-snug text-slate-500 ${visible ? "" : "invisible"}`}
      aria-hidden={visible ? undefined : true}
    >
      {LIFETIME_PRICE_CHARGE_NOTE}
    </p>
  );
}

/** La respuesta del FAQ de precio, con el mismo toggle. El JSON-LD sigue en ARS. */
export function LifetimeFaqAnswer({ text }: { text: string }) {
  const { currency, choose } = useContext(PriceCurrencyContext);
  const ars = lifetimeAmount("ARS");
  const [before, after] = text.split(ars);
  return (
    <div className="mt-3">
      <CurrencyToggle currency={currency} onChoose={choose} />
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {after === undefined ? text : `${before}${lifetimeAmount(currency)}${after}`}
      </p>
      <ChargeNote currency={currency} />
    </div>
  );
}

/**
 * Precio del Lifetime con toggle ARS | USD. El server manda ARS; el cliente
 * puede cambiarlo sin mover el alto, porque la aclaración ocupa lugar siempre.
 */
export default function LifetimePrice({
  variant = "card",
  align = "start",
  lead,
  prominent = false,
}: {
  variant?: "card" | "compact";
  align?: "start" | "center";
  /** Texto fijo arriba del monto, para una celda de comparación. */
  lead?: string;
  /** El monto de /precios, un poco más grande desde sm. */
  prominent?: boolean;
}) {
  const { currency, choose } = useContext(PriceCurrencyContext);
  const centered = align === "center";
  const amountClass =
    variant === "card"
      ? prominent
        ? "mt-2 text-3xl font-bold leading-tight tracking-tight sm:text-4xl"
        : "mt-2 text-3xl font-bold leading-tight tracking-tight"
      : "mt-1 text-sm font-semibold leading-snug";

  return (
    <div className={centered ? "flex flex-col items-center text-center" : "flex flex-col items-start text-left"}>
      <CurrencyToggle currency={currency} onChoose={choose} />
      {lead ? <p className="mt-1 text-sm leading-snug">{lead}</p> : null}
      <p className={amountClass}>{lifetimeAmount(currency)}</p>
      <ChargeNote currency={currency} />
    </div>
  );
}
