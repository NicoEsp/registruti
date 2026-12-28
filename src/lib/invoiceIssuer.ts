import type { Profile } from "@/lib/types";

/** Datos del emisor (el usuario) que van en el invoice: el "De:" y cómo cobrar. */
export interface InvoiceIssuer {
  businessName?: string | null;
  taxId?: string | null;
  email?: string | null;
  address?: string | null;
  /** Alias/CBU, PayPal, Wise, cripto… texto libre, al pie del invoice. */
  paymentDetails?: string | null;
  /** Logo propio (data URI). Solo con lifetime access. */
  logo?: string | null;
  /** Lifetime access: el invoice sale sin la marca Registruti. */
  unbranded?: boolean;
}

/** ¿Hay algo que mostrar en el bloque "De:"? Los datos de pago van aparte. */
export function hasIssuerData(issuer?: InvoiceIssuer | null): issuer is InvoiceIssuer {
  return !!issuer && !!(issuer.businessName || issuer.taxId || issuer.email || issuer.address);
}

/**
 * Del perfil (snake_case, tal como sale de la base o del RPC del link público)
 * al emisor del invoice. Null si no hay perfil ni nada que cambiar por el plan.
 * Sin `unbranded` (lifetime access) el logo no sale, aunque esté guardado.
 */
export function issuerFromProfile(
  profile:
    | Partial<
        Pick<Profile, "business_name" | "tax_id" | "email" | "address" | "payment_details" | "logo">
      >
    | null
    | undefined,
  unbranded = false
): InvoiceIssuer | null {
  if (!profile) return unbranded ? { unbranded } : null;
  return {
    businessName: profile.business_name ?? null,
    taxId: profile.tax_id ?? null,
    email: profile.email ?? null,
    address: profile.address ?? null,
    paymentDetails: profile.payment_details ?? null,
    logo: unbranded ? profile.logo ?? null : null,
    unbranded,
  };
}
