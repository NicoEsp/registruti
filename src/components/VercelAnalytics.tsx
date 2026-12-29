"use client";

import { Analytics } from "@vercel/analytics/next";
import { sanitizeAnalyticsUrl } from "@/lib/analyticsSanitize";

/**
 * Vercel Web Analytics, con la URL saneada antes de salir.
 * El script de Vercel suele mandar pathname, pero si alguna versión incluye
 * hash o query con tokens de Supabase, no tienen que llegar al tercero.
 */
export default function VercelAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => ({
        ...event,
        url: sanitizeAnalyticsUrl(event.url),
      })}
    />
  );
}
