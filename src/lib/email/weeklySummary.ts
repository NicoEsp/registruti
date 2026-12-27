import type { SupabaseClient } from "@supabase/supabase-js";
import { addMoney, summarizeByClient, type Money } from "@/lib/billing";
import { timeZoneFor } from "@/lib/countries";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { addDays, parseISODate, startOfWeek, toISODate } from "@/lib/format";
import type { Client, TimeEntry } from "@/lib/types";

export interface WeeklySummary {
  /** Lunes y domingo de la semana, YYYY-MM-DD: la misma que muestra el tracker. */
  weekStart: string;
  weekEnd: string;
  weekMinutes: number;
  /** Todo lo facturable que no está en ningún invoice, de cualquier semana. */
  uninvoicedMinutes: number;
  uninvoiced: Money;
  /** Parte de `uninvoicedMinutes` de clientes sin tarifa: no suma a los montos. */
  unratedMinutes: number;
}

/** La semana en curso para el usuario, según la zona horaria de su país. */
export function currentWeek(
  country: string | null,
  now = new Date()
): { weekStart: string; weekEnd: string } {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZoneFor(country),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const monday = startOfWeek(parseISODate(today));
  return { weekStart: toISODate(monday), weekEnd: toISODate(addDays(monday, 6)) };
}

type PendingEntry = Pick<TimeEntry, "client_id" | "duration_minutes" | "billable" | "invoice_id">;

/** Los números del mail. `admin` bypassa RLS: cada query filtra por `userId`. */
export async function loadWeeklySummary(
  admin: SupabaseClient,
  userId: string,
  week: { weekStart: string; weekEnd: string }
): Promise<WeeklySummary> {
  const [logged, pending, clients] = await Promise.all([
    fetchAllRows<Pick<TimeEntry, "duration_minutes">>((from, to) =>
      admin
        .from("time_entries")
        .select("duration_minutes", { count: "exact" })
        .eq("user_id", userId)
        .gte("entry_date", week.weekStart)
        .lte("entry_date", week.weekEnd)
        .order("id")
        .range(from, to)
    ),
    fetchAllRows<PendingEntry>((from, to) =>
      admin
        .from("time_entries")
        .select("client_id,duration_minutes,billable,invoice_id", { count: "exact" })
        .eq("user_id", userId)
        .eq("billable", true)
        .is("invoice_id", null)
        .order("id")
        .range(from, to)
    ),
    fetchAllRows<Pick<Client, "id" | "hourly_rate" | "currency">>((from, to) =>
      admin
        .from("clients")
        .select("id,hourly_rate,currency", { count: "exact" })
        .eq("user_id", userId)
        .order("id")
        .range(from, to)
    ),
  ]);
  const error = logged.error ?? pending.error ?? clients.error;
  if (error) throw new Error(error.message);

  const summary: WeeklySummary = {
    ...week,
    weekMinutes: logged.data!.reduce((sum, e) => sum + e.duration_minutes, 0),
    uninvoicedMinutes: 0,
    uninvoiced: {},
    unratedMinutes: 0,
  };

  const clientById = new Map(clients.data!.map((c) => [c.id, c]));
  for (const [clientId, billing] of summarizeByClient(pending.data!, clientById, new Map())) {
    summary.uninvoicedMinutes += billing.uninvoicedMinutes;
    if (!((clientById.get(clientId)?.hourly_rate ?? 0) > 0)) {
      summary.unratedMinutes += billing.uninvoicedMinutes;
      continue;
    }
    for (const [currency, amount] of Object.entries(billing.uninvoiced)) {
      addMoney(summary.uninvoiced, currency, amount);
    }
  }
  return summary;
}
