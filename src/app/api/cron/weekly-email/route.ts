import type { NextRequest } from "next/server";
import { localeFor } from "@/lib/countries";
import { hasBearer } from "@/lib/cronAuth";
import { resendConfigured, sendEmail } from "@/lib/email/resend";
import { unsubscribeFor } from "@/lib/email/unsubscribe";
import { currentWeek, loadWeeklySummary } from "@/lib/email/weeklySummary";
import { weeklySummaryEmail } from "@/lib/email/weeklySummaryEmail";
import { getAdminClient } from "@/lib/supabaseAdmin";

// Resumen semanal por mail. Lo llama el cron de Vercel (vercel.json) los
// viernes a las 20:00 UTC: 17:00 en Buenos Aires, 14:00 en Ciudad de México.
// Le llega a toda cuenta que no lo haya apagado y siga cargando horas
// (weekly_email_recipients), una vez por semana.
//
// Hay una segunda pasada los sábados a las 13:00 UTC para quien quedó afuera el
// viernes: cupo de Resend agotado, corte a mitad de corrida. Cae dentro de las
// 24 h de la clave de idempotencia, así que tampoco repite un mail que salió y
// no llegó a marcarse.
//
// Env vars (Vercel, solo Production): CRON_SECRET, que Vercel manda sola en el
// header Authorization, y RESEND_API_KEY.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Recipient {
  user_id: string;
  email: string;
  country: string | null;
  unsubscribe_token: string;
  last_sent_week: string | null;
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response("CRON_SECRET no configurada.", { status: 500 });
  if (!hasBearer(req, secret)) return new Response("No autorizado.", { status: 401 });
  if (!resendConfigured()) return new Response("RESEND_API_KEY no configurada.", { status: 500 });

  const admin = getAdminClient();
  const { data, error } = await admin.rpc("weekly_email_recipients");
  if (error) {
    return new Response(`No se pudo leer a quién mandarle: ${error.message}`, { status: 500 });
  }

  const result = { sent: 0, skipped: 0, failed: 0 };
  const recipients = (data ?? []) as Recipient[];

  // De a uno: el límite de Resend es por segundo y lo comparten otros productos
  // de la cuenta. Los errores se registran con el id, nunca con el email.
  for (const [i, r] of recipients.entries()) {
    try {
      const week = currentWeek(r.country);
      if (r.last_sent_week && r.last_sent_week >= week.weekStart) {
        result.skipped++;
        continue;
      }
      const summary = await loadWeeklySummary(admin, r.user_id, week);
      const unsubscribe = unsubscribeFor(r.unsubscribe_token);
      const sent = await sendEmail({
        to: r.email,
        ...weeklySummaryEmail(summary, {
          locale: localeFor(r.country),
          unsubscribeUrl: unsubscribe.url,
        }),
        headers: unsubscribe.headers,
        idempotencyKey: `weekly-email/${r.user_id}/${week.weekStart}`,
      });
      if (!sent.ok) {
        console.error(`[weekly-email] ${r.user_id}: ${sent.reason}`);
        if (sent.quota) {
          result.failed += recipients.length - i;
          break;
        }
        result.failed++;
        continue;
      }
      result.sent++;

      const { error: markError } = await admin
        .from("email_settings")
        .update({ last_sent_week: week.weekStart })
        .eq("user_id", r.user_id);
      if (markError) {
        console.error(`[weekly-email] ${r.user_id}: enviado sin marcar (${markError.message})`);
      }
    } catch (e) {
      console.error(`[weekly-email] ${r.user_id}: ${e instanceof Error ? e.message : String(e)}`);
      result.failed++;
    }
  }

  // Con fallas responde 500 para que la corrida salga en rojo en Vercel.
  return Response.json(result, { status: result.failed > 0 ? 500 : 200 });
}
