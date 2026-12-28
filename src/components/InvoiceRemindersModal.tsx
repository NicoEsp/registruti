"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Modal from "@/components/Modal";
import UpgradeModal from "@/components/UpgradeModal";
import { capture } from "@/lib/analytics";
import { showToast } from "@/lib/appEvents";
import { addDays, formatShortDate, parseISODate, toISODate } from "@/lib/format";
import { fetchPlanStatus, type PlanStatus } from "@/lib/plan";
import { supabase } from "@/lib/supabase";
import type { Client, Invoice } from "@/lib/types";

// Mismas etapas y márgenes que invoice_reminders_due en la base.
const STAGES = [
  { stage: "before", label: "3 días antes", offset: -3, margin: 1 },
  { stage: "due", label: "El día del vencimiento", offset: 0, margin: 1 },
  { stage: "overdue", label: "7 días después", offset: 7, margin: 2 },
] as const;

interface Reminders {
  enabled: boolean;
  reply_to: string | null;
  opted_out: boolean;
  sends: { stage: string; email: string; sent_at: string | null }[];
}

/** La misma validación que invoice_reminders_due. */
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const PRIMARY =
  "rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50";
const SECONDARY =
  "rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50";

/** Recordatorios de cobro de un invoice: a quién, cuándo y qué ya salió. */
export default function InvoiceRemindersModal({
  invoice,
  client,
  businessName,
  onClose,
  onDueDateSaved,
}: {
  invoice: Invoice;
  client: Client;
  businessName: string | null;
  onClose: () => void;
  onDueDateSaved: (dueDate: string) => void;
}) {
  const [plan, setPlan] = useState<PlanStatus | null>(null);
  const [reminders, setReminders] = useState<Reminders | null>(null);
  const [dueDate, setDueDate] = useState(invoice.due_date ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchPlanStatus(),
      supabase.rpc("get_invoice_reminders", { p_invoice_id: invoice.id }),
    ]).then(([planStatus, res]) => {
      if (cancelled) return;
      setPlan(planStatus);
      if (res.error || !res.data) {
        setError(
          `No pudimos cargar los recordatorios: ${res.error?.message ?? "invoice no encontrado"}`
        );
      } else setReminders(res.data as Reminders);
    });
    return () => {
      cancelled = true;
    };
  }, [invoice.id]);

  async function toggle(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (enabled && !invoice.due_date) {
        const { error: err } = await supabase
          .from("invoices")
          .update({ due_date: dueDate })
          .eq("id", invoice.id);
        if (err) throw new Error(`No se pudo guardar el vencimiento: ${err.message}`);
        onDueDateSaved(dueDate);
      }
      const { error: err } = await supabase.rpc("set_invoice_reminders", {
        p_invoice_id: invoice.id,
        p_enabled: enabled,
      });
      if (err) throw new Error(`No se pudo guardar: ${err.message}`);
      capture("invoice_reminders_toggled", { enabled });
      showToast(enabled ? "✓ Recordatorios activados" : "✓ Recordatorios apagados");
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
      setBusy(false);
    }
  }

  function close() {
    if (!busy) onClose();
  }

  // Quien ya los tenía activos y dejó de tener lifetime access puede apagarlos.
  if (plan?.entitlementKnown && !plan.pro && reminders && !reminders.enabled) {
    return <UpgradeModal reason="reminders" onClose={onClose} />;
  }

  const email = client.email?.trim();
  // En UTC, como invoice_reminders_due.
  const today = new Date().toISOString().slice(0, 10);

  /** Lo que falta para poder mandarlos, si falta algo. */
  const missing = !email ? (
    <>
      {client.name} no tiene email cargado.{" "}
      <Link href="/clients" className="font-medium underline">
        Cargarlo en Clientes
      </Link>
    </>
  ) : !EMAIL.test(email) ? (
    <>
      El email de {client.name} no es válido.{" "}
      <Link href="/clients" className="font-medium underline">
        Corregirlo en Clientes
      </Link>
    </>
  ) : !businessName?.trim() ? (
    <>
      Falta tu nombre: es quien firma el mail.{" "}
      <Link href="/settings" className="font-medium underline">
        Cargarlo en Ajustes
      </Link>
    </>
  ) : reminders?.opted_out ? (
    <>{client.name} pidió no recibir más recordatorios tuyos.</>
  ) : null;

  function stageStatus({ stage, offset, margin }: (typeof STAGES)[number]): string {
    const send = reminders?.sends.find((s) => s.stage === stage);
    if (send?.sent_at) return `Enviado el ${formatShortDate(toISODate(new Date(send.sent_at)))}`;
    if (send) return "No se pudo confirmar";
    if (!dueDate) return "";
    const day = addDays(parseISODate(dueDate), offset);
    return toISODate(addDays(day, margin)) < today
      ? "Ya pasó"
      : formatShortDate(toISODate(day));
  }

  return (
    <Modal title="Recordatorios de cobro" onClose={close}>
      <div className="space-y-4">
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {!reminders || !plan ? (
          !error && <p className="text-sm text-slate-400">Cargando…</p>
        ) : (
          <>
            <p className="text-sm text-slate-600">
              {email ? (
                <>
                  Le mandamos un mail a <strong className="break-all font-medium">{email}</strong>{" "}
                  en tu nombre, con el link al invoice.
                </>
              ) : (
                "Le mandamos un mail a tu cliente en tu nombre, con el link al invoice."
              )}
              {reminders.reply_to && (
                <>
                  {" "}
                  Si responde, te llega a <span className="break-all">{reminders.reply_to}</span>.
                </>
              )}
            </p>

            {missing && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{missing}</p>
            )}

            {!invoice.due_date && (
              <label className="block text-sm font-medium text-slate-700">
                Vencimiento
                <input
                  type="date"
                  value={dueDate}
                  min={invoice.issue_date}
                  disabled={busy}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal focus:border-brand-500 focus:outline-none disabled:opacity-50"
                />
              </label>
            )}

            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
              {STAGES.map((s) => (
                <li key={s.stage} className="flex justify-between gap-4 px-3 py-2.5">
                  <span className="text-slate-700">{s.label}</span>
                  <span className="text-right text-slate-500">{stageStatus(s)}</span>
                </li>
              ))}
            </ul>

            <p className="text-xs text-slate-500">
              {invoice.status === "draft"
                ? "Empiezan a salir cuando marques el invoice como enviado y se cortan cuando lo marques pagado."
                : "Se cortan cuando marcás el invoice como pagado."}
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={close} disabled={busy} className={SECONDARY}>
                Cerrar
              </button>
              {reminders.enabled ? (
                <button onClick={() => toggle(false)} disabled={busy} className={SECONDARY}>
                  {busy ? "Guardando…" : "Apagar"}
                </button>
              ) : (
                <button
                  onClick={() => toggle(true)}
                  disabled={busy || !!missing || !dueDate}
                  className={PRIMARY}
                >
                  {busy ? "Guardando…" : "Activar"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
