import type { Metadata } from "next";
import { supabase } from "@/lib/supabase";
import type { PublicInvoice } from "@/lib/types";

// Los invoices compartidos son privados (datos de clientes y montos): nunca
// deben indexarse, ni siquiera si alguien enlaza el token público. Y el token
// no debe viajar en el header Referer si la página enlaza a otro sitio.
const PRIVATE: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

// Con lifetime access el invoice va sin marca, también en la pestaña y en la
// vista previa que arma WhatsApp o el mail al pegar el link. En el plan gratis
// quedan las de la app. Sin nombres ni montos: la vista previa la ve cualquiera.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  let data: PublicInvoice | null = null;
  try {
    data = (await supabase.rpc("get_public_invoice", { p_token: token })).data;
  } catch {
    /* sin datos: los metadatos por defecto */
  }
  if (!data?.unbranded) return PRIVATE;
  const title = `Invoice ${data.invoice.invoice_number}`;
  const description = "Detalle de horas y monto a cobrar.";
  return {
    ...PRIVATE,
    title: { absolute: title },
    description,
    openGraph: { type: "website", title, description, images: [] },
    twitter: { card: "summary", title, description, images: [] },
  };
}

export default function PublicInvoiceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
