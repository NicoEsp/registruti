"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import ConfirmDialog from "@/components/ConfirmDialog";
import Modal from "@/components/Modal";
import InvoiceDocument from "@/components/InvoiceDocument";
import ActionMenu from "@/components/ActionMenu";
import InvoiceRemindersModal from "@/components/InvoiceRemindersModal";
import { supabase } from "@/lib/supabase";
import { showToast } from "@/lib/appEvents";
import { fetchIssuer } from "@/lib/profile";
import { fetchInvoiceEntries } from "@/lib/invoiceEntries";
import { downloadInvoicePdf, type InvoiceIssuer } from "@/lib/invoicePdf";
import {
  MAX_INVOICE_NOTES,
  type Client,
  type Invoice,
  type InvoiceStatus,
  type TimeEntry,
} from "@/lib/types";
import { invoiceStatusLabel, invoiceStatusStyle } from "@/lib/invoiceStatus";

const ACTION_CLASS =
  "flex h-10 flex-1 items-center justify-center whitespace-nowrap rounded-lg px-3 text-sm sm:h-[34px] sm:flex-none";

export default function InvoiceDetailPage() {
  return (
    <AppShell>
      <InvoiceDetail />
    </AppShell>
  );
}

function InvoiceDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [issuer, setIssuer] = useState<InvoiceIssuer | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingRegen, setConfirmingRegen] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [showingReminders, setShowingReminders] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const { data: inv, error: invErr } = await supabase
      .from("invoices")
      .select("*")
      .eq("id", id)
      .single();
    if (invErr || !inv) {
      setError(invErr?.message ?? "Invoice no encontrado");
      setLoading(false);
      return;
    }
    const [clientRes, entriesRes, issuerData] = await Promise.all([
      supabase.from("clients").select("*").eq("id", inv.client_id).single(),
      fetchInvoiceEntries(inv.id),
      fetchIssuer(),
    ]);
    setInvoice(inv);
    setClient(clientRes.data);
    setEntries(entriesRes.data ?? []);
    setIssuer(issuerData);
    // Sin las entradas, el detalle y el PDF quedarían incompletos: mejor el error.
    setError(
      entriesRes.error
        ? `No se pudieron cargar las entradas del invoice: ${entriesRes.error.message}`
        : null
    );
    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function updateStatus(status: InvoiceStatus) {
    if (!invoice) return;
    const { error: err } = await supabase
      .from("invoices")
      .update({ status })
      .eq("id", invoice.id);
    if (err) setError(err.message);
    else loadData();
  }

  async function handleDelete() {
    if (!invoice) return;
    const { error: err } = await supabase.from("invoices").delete().eq("id", invoice.id);
    setConfirmingDelete(false);
    if (err) setError(err.message);
    else router.push("/invoices");
  }

  function copyPublicLink() {
    if (!invoice) return;
    const url = `${window.location.origin}/i/${invoice.share_token}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  // Rota el token: el link compartido anteriormente deja de funcionar.
  async function regenerateLink() {
    if (!invoice) return;
    setRegenBusy(true);
    const { data, error: err } = await supabase.rpc("regenerate_share_token", {
      p_invoice_id: invoice.id,
    });
    setRegenBusy(false);
    setConfirmingRegen(false);
    if (err || typeof data !== "string") {
      setError(err?.message ?? "No se pudo regenerar el link (¿migración sin aplicar?).");
      return;
    }
    setInvoice({ ...invoice, share_token: data });
    showToast("✓ Link regenerado: el anterior dejó de funcionar");
  }

  if (loading) return <p className="text-sm text-slate-400">Cargando…</p>;
  if (error || !invoice || !client)
    return (
      <div className="mx-auto max-w-3xl">
        <p className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          {error ?? "Invoice no encontrado"}
        </p>
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-6 flex flex-wrap items-center gap-x-3 gap-y-4 sm:gap-x-2">
        <Link href="/invoices" className="text-sm text-slate-500 hover:text-slate-800">
          ← Invoices
        </Link>
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium ${invoiceStatusStyle(invoice)}`}
        >
          {invoiceStatusLabel(invoice)}
        </span>
        {/* A la vista, lo que se hace con cada invoice; el resto va en el menú.
            En mobile el menú queda arriba y los botones ocupan su propia fila. */}
        <div className="order-last flex w-full gap-2 sm:order-none sm:ml-auto sm:w-auto">
          {invoice.status === "draft" && (
            <button
              onClick={() => updateStatus("sent")}
              className={`${ACTION_CLASS} border border-slate-300 bg-white hover:bg-slate-50`}
            >
              Marcar enviado
            </button>
          )}
          {invoice.status === "sent" && (
            <button
              onClick={() => updateStatus("paid")}
              className={`${ACTION_CLASS} border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}
            >
              Marcar pagado
            </button>
          )}
          <button
            onClick={copyPublicLink}
            title="Copiar el link público"
            className={`${ACTION_CLASS} min-w-[6.5rem] border border-slate-300 bg-white hover:bg-slate-50`}
          >
            {copied ? "¡Copiado!" : "Copiar link"}
          </button>
          <button
            onClick={() =>
              downloadInvoicePdf({
                invoice,
                clientName: client.name,
                clientContact: client.contact_name,
                clientEmail: client.email,
                entries,
                issuer,
              })
            }
            aria-label="Descargar PDF"
            className={`${ACTION_CLASS} bg-brand-600 font-medium text-white hover:bg-brand-700`}
          >
            <span className="hidden sm:inline">Descargar&nbsp;</span>PDF
          </button>
        </div>
        <ActionMenu
          label="Más acciones"
          className="ml-auto sm:ml-0"
          items={[
            {
              label: invoice.notes ? "Editar notas" : "Agregar notas",
              onSelect: () => setEditingNotes(true),
            },
            // Pagado no hay nada que recordar.
            ...(invoice.status === "paid"
              ? []
              : [{ label: "Recordatorios de cobro", onSelect: () => setShowingReminders(true) }]),
            { label: "Imprimir", onSelect: () => window.print() },
            { label: "Regenerar link público", onSelect: () => setConfirmingRegen(true) },
            { label: "Eliminar invoice", onSelect: () => setConfirmingDelete(true), danger: true },
          ]}
        />
      </div>

      <InvoiceDocument
        invoice={invoice}
        clientName={client.name}
        clientContact={client.contact_name}
        clientEmail={client.email}
        entries={entries}
        issuer={issuer}
      />

      {editingNotes && (
        <NotesModal
          invoice={invoice}
          onClose={() => setEditingNotes(false)}
          onSaved={(notes) => {
            setInvoice((prev) => (prev ? { ...prev, notes } : prev));
            setEditingNotes(false);
            showToast("✓ Notas guardadas");
          }}
        />
      )}

      {showingReminders && (
        <InvoiceRemindersModal
          invoice={invoice}
          client={client}
          businessName={issuer?.businessName ?? null}
          onClose={() => setShowingReminders(false)}
          onDueDateSaved={(due_date) =>
            setInvoice((prev) => (prev ? { ...prev, due_date } : prev))
          }
        />
      )}

      {confirmingDelete && (
        <ConfirmDialog
          title="Eliminar invoice"
          message={`Se va a eliminar el invoice ${invoice.invoice_number}. Las horas asociadas vuelven a quedar disponibles para facturar.`}
          confirmLabel="Eliminar"
          danger
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}

      {confirmingRegen && (
        <ConfirmDialog
          title="Regenerar link público"
          message="Se genera un link nuevo y el que compartiste hasta ahora deja de funcionar. Usalo si el link se filtró o lo tiene alguien que no debería."
          confirmLabel="Regenerar"
          busy={regenBusy}
          onConfirm={regenerateLink}
          onCancel={() => setConfirmingRegen(false)}
        />
      )}
    </div>
  );
}

function NotesModal({
  invoice,
  onClose,
  onSaved,
}: {
  invoice: Invoice;
  onClose: () => void;
  onSaved: (notes: string | null) => void;
}) {
  const [notes, setNotes] = useState(invoice.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const value = notes.trim() || null;
    const { error: err } = await supabase
      .from("invoices")
      .update({ notes: value })
      .eq("id", invoice.id);
    setBusy(false);
    if (err) setError(`No se pudieron guardar las notas: ${err.message}`);
    else onSaved(value);
  }

  // Mientras guarda no se cierra: si se reabriera el editor, la respuesta del
  // guardado anterior lo cerraría con lo nuevo sin guardar.
  function close() {
    if (!busy) onClose();
  }

  return (
    <Modal title="Notas del invoice" onClose={close}>
      <div className="space-y-3">
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={MAX_INVOICE_NOTES}
          rows={5}
          aria-label="Notas del invoice"
          placeholder="Ej: número de orden de compra o condiciones de pago"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
        <p className="text-xs text-slate-400">
          Tu cliente las ve en el PDF y en el link público, aunque ya se lo hayas mandado.
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={close}
            disabled={busy}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            onClick={save}
            disabled={busy}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {busy ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
