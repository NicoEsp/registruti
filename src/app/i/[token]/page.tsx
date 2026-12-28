"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import InvoiceDocument from "@/components/InvoiceDocument";
import InvoiceActions from "@/components/InvoiceActions";
import { supabase } from "@/lib/supabase";
import { capture } from "@/lib/analytics";
import { issuerFromProfile } from "@/lib/invoiceIssuer";
import { SITE_URL } from "@/lib/site";
import type { PublicInvoice } from "@/lib/types";
import { invoiceStatusLabel, invoiceStatusStyle } from "@/lib/invoiceStatus";

// Pie del invoice público: quien lo abre todavía no conoce Registruti.
const BRAND_HREF = `${SITE_URL}/?utm_source=invoice&utm_medium=referral&utm_campaign=link_publico`;

export default function PublicInvoicePage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PublicInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .rpc("get_public_invoice", { p_token: token })
      .then(({ data: result, error: err }) => {
        if (err) setError(err.message);
        else if (!result) setError("Invoice no encontrado");
        else setData(result as PublicInvoice);
        setLoading(false);
      });
  }, [token]);

  // Quien abre el enlace es el cliente del usuario, no el usuario: es la única
  // vez que Registruti se muestra a alguien que no se registró. Sin nombres ni
  // montos, igual que el resto de los eventos.
  useEffect(() => {
    if (!data) return;
    capture("invoice_viewed", { status: data.invoice.status, currency: data.invoice.currency });
  }, [data]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-400">
        Cargando…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="rounded-lg bg-red-50 px-6 py-4 text-sm text-red-700">
          {error ?? "Invoice no encontrado"}
        </p>
      </div>
    );
  }

  // El RPC trae el perfil del emisor a partir de la migración 20261023000010;
  // antes de aplicarla la clave no viene y el invoice sale sin "De:", como
  // hasta ahora.
  const issuer = issuerFromProfile(data.issuer, data.unbranded === true);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 print:bg-white print:p-0">
      <div className="mx-auto max-w-3xl">
        <div className="no-print mb-6 flex items-center justify-between">
          <span
            className={`rounded px-2 py-0.5 text-xs font-medium ${invoiceStatusStyle(data.invoice)}`}
          >
            {invoiceStatusLabel(data.invoice)}
          </span>
          <div className="flex gap-2">
            <InvoiceActions
              invoice={data.invoice}
              clientName={data.client.name}
              clientContact={data.client.contact_name}
              clientEmail={data.client.email}
              entries={data.entries}
              issuer={issuer}
            />
          </div>
        </div>
        <InvoiceDocument
          invoice={data.invoice}
          clientName={data.client.name}
          clientContact={data.client.contact_name}
          clientEmail={data.client.email}
          entries={data.entries}
          issuer={issuer}
          brandHref={BRAND_HREF}
        />
      </div>
    </div>
  );
}
