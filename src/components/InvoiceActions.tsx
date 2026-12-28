"use client";

import { downloadInvoicePdf, type InvoicePdfData } from "@/lib/invoicePdf";

/**
 * Botones del link público de un invoice (descargar PDF / imprimir). La vista
 * autenticada tiene los suyos, con "Imprimir" dentro del menú de más acciones.
 */
export default function InvoiceActions(props: InvoicePdfData) {
  return (
    <>
      <button
        onClick={() => downloadInvoicePdf(props)}
        className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700"
      >
        Descargar PDF
      </button>
      <button
        onClick={() => window.print()}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
      >
        Imprimir
      </button>
    </>
  );
}
