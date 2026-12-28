import type { Client, Invoice, TimeEntry } from "@/lib/types";

// Cuánto valen las horas. Lo usan la pantalla de Reportes, su CSV, el
// report_summary del MCP y el resumen semanal por mail, para que todos den el
// mismo número.

export type InvoiceRate = Pick<Invoice, "id" | "hourly_rate" | "currency">;
type BillableEntry = Pick<
  TimeEntry,
  "client_id" | "duration_minutes" | "billable" | "invoice_id"
>;

/** Montos por código de moneda. Nunca se suman monedas distintas. */
export type Money = Record<string, number>;

export interface ClientBilling {
  minutes: number;
  billableMinutes: number;
  /** Facturable y todavía fuera de cualquier invoice. */
  uninvoicedMinutes: number;
  billable: Money;
  uninvoiced: Money;
}

/**
 * Monto de una duración, redondeado a centavos como en `create_invoice`. La
 * tarifa se pasa a centavos enteros (en la base tiene 2 decimales) para que la
 * cuenta sea exacta: en punto flotante, 30 minutos a 1.15 daban 0.57 y no 0.58.
 */
export function amountFor(minutes: number, rate: number): number {
  return Math.round((minutes * Math.round(rate * 100)) / 60) / 100;
}

export function addMoney(into: Money, currency: string, amount: number): void {
  into[currency] = Math.round(((into[currency] ?? 0) + amount) * 100) / 100;
}

/**
 * Tarifa y moneda de una entrada. Lo ya facturado conserva las de su invoice:
 * cambiar la tarifa del cliente no puede cambiar lo que ya se cobró. El resto
 * va con las del cliente, que son con las que se facturaría hoy.
 */
export function rateFor(
  entry: Pick<TimeEntry, "invoice_id">,
  client: Pick<Client, "hourly_rate" | "currency"> | undefined,
  invoiceRates: Map<string, InvoiceRate>
): { hourly_rate: number; currency: string } | null {
  const invoice = entry.invoice_id ? invoiceRates.get(entry.invoice_id) : undefined;
  return invoice ?? client ?? null;
}

/**
 * Horas y montos por cliente. Suma los minutos de cada invoice antes de
 * redondear, igual que la base al emitirlo, para que un invoice entero dentro
 * del período dé exactamente su total.
 */
export function summarizeByClient(
  entries: BillableEntry[],
  clientById: Map<string, Pick<Client, "hourly_rate" | "currency">>,
  invoiceRates: Map<string, InvoiceRate>
): Map<string, ClientBilling> {
  const summary = new Map<string, ClientBilling>();
  // cliente -> invoice (null = sin facturar) -> minutos facturables
  const groups = new Map<string, Map<string | null, number>>();

  for (const e of entries) {
    let agg = summary.get(e.client_id);
    if (!agg) {
      agg = { minutes: 0, billableMinutes: 0, uninvoicedMinutes: 0, billable: {}, uninvoiced: {} };
      summary.set(e.client_id, agg);
      groups.set(e.client_id, new Map());
    }
    agg.minutes += e.duration_minutes;
    if (!e.billable) continue;
    agg.billableMinutes += e.duration_minutes;
    if (e.invoice_id == null) agg.uninvoicedMinutes += e.duration_minutes;
    const byInvoice = groups.get(e.client_id)!;
    byInvoice.set(e.invoice_id, (byInvoice.get(e.invoice_id) ?? 0) + e.duration_minutes);
  }

  for (const [clientId, byInvoice] of groups) {
    const agg = summary.get(clientId)!;
    for (const [invoice_id, minutes] of byInvoice) {
      const rate = rateFor({ invoice_id }, clientById.get(clientId), invoiceRates);
      if (!rate) continue;
      const amount = amountFor(minutes, rate.hourly_rate);
      addMoney(agg.billable, rate.currency, amount);
      if (invoice_id == null) addMoney(agg.uninvoiced, rate.currency, amount);
    }
  }
  return summary;
}
