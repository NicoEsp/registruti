import type { NextRequest } from "next/server";
import { localeFor } from "@/lib/countries";
import { hasBearer } from "@/lib/cronAuth";
import { invoiceReminderEmail, type InvoiceReminder } from "@/lib/email/invoiceReminderEmail";
import { resendConfigured, sendEmail } from "@/lib/email/resend";
import { unsubscribeFor } from "@/lib/email/unsubscribe";
import { getAdminClient } from "@/lib/supabaseAdmin";

// Recordatorios de cobro: un mail al cliente 3 días antes del vencimiento, ese
// día y 7 días después (invoice_reminders_due). Lo llama el cron de Vercel
// (vercel.json) todos los días a las 14:00 UTC: 11:00 en Buenos Aires, 8:00 en
// Ciudad de México.
//
// Cada recordatorio se reserva en la base antes de mandarlo. Si Resend no lo
// aceptó se libera, y la corrida del día siguiente lo reintenta mientras siga en
// fecha. Si no se sabe si salió (sin respuesta, o corrida cortada), queda
// reservado: la clave de Resend dura 24 h y no cubre el reintento, y es peor
// reclamarle dos veces a un cliente que saltear un aviso.
//
// Env vars (Vercel, solo Production): CRON_SECRET y RESEND_API_KEY.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Un envío con sus reintentos tarda hasta 32 s: después de esto no entra otro. */
const LAST_START_MS = 25_000;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response("CRON_SECRET no configurada.", { status: 500 });
  if (!hasBearer(req, secret)) return new Response("No autorizado.", { status: 401 });
  if (!resendConfigured()) return new Response("RESEND_API_KEY no configurada.", { status: 500 });

  const admin = getAdminClient();
  const { data, error } = await admin.rpc("invoice_reminders_due");
  if (error) {
    return new Response(`No se pudo leer qué recordar: ${error.message}`, { status: 500 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const startedAt = Date.now();
  const result = { sent: 0, skipped: 0, failed: 0 };
  const due = (data ?? []) as { invoice_id: string; stage: string }[];

  // De a uno, como los otros mails. Los errores se registran con el id del
  // invoice, nunca con el email.
  for (const [i, { invoice_id, stage }] of due.entries()) {
    // Lo que no entra queda sin reservar y sale mañana.
    if (Date.now() - startedAt > LAST_START_MS) {
      console.error(`[reminders] sin tiempo para ${due.length - i}`);
      result.failed += due.length - i;
      break;
    }
    try {
      const claim = await admin.rpc("claim_invoice_reminder", {
        p_invoice_id: invoice_id,
        p_stage: stage,
      });
      if (claim.error) throw new Error(claim.error.message);
      const reminder = (claim.data as InvoiceReminder[])[0];
      if (!reminder) {
        result.skipped++;
        continue;
      }

      const unsubscribe = unsubscribeFor(
        reminder.unsubscribe_token,
        "/api/email/reminders/unsubscribe"
      );
      const sent = await sendEmail({
        to: reminder.email,
        fromName: reminder.business_name,
        replyTo: reminder.reply_to ?? undefined,
        ...invoiceReminderEmail(reminder, {
          today,
          locale: localeFor(reminder.country),
          unsubscribeUrl: unsubscribe.url,
        }),
        headers: unsubscribe.headers,
        idempotencyKey: `invoice-reminder/${invoice_id}/${reminder.due_date}/${stage}`,
      });

      const sends = admin.from("invoice_reminder_sends");
      if (sent.ok) {
        result.sent++;
        const { error: markError } = await sends
          .update({ sent_at: new Date().toISOString() })
          .eq("id", reminder.send_id);
        if (markError) {
          console.error(`[reminders] ${invoice_id}: enviado sin marcar (${markError.message})`);
        }
        continue;
      }

      console.error(`[reminders] ${invoice_id}: ${sent.reason}`);
      // Rechazado también queda reservado: reintentar da lo mismo. La pantalla
      // muestra los dos casos.
      if (!sent.rejected && !sent.uncertain) {
        const { error: releaseError } = await sends.delete().eq("id", reminder.send_id);
        if (releaseError) {
          console.error(`[reminders] ${invoice_id}: sin liberar (${releaseError.message})`);
        }
      }
      if (sent.quota) {
        result.failed += due.length - i;
        break;
      }
      result.failed++;
    } catch (e) {
      console.error(`[reminders] ${invoice_id}: ${e instanceof Error ? e.message : String(e)}`);
      result.failed++;
    }
  }

  // Con fallas responde 500 para que la corrida salga en rojo en Vercel.
  return Response.json(result, { status: result.failed > 0 ? 500 : 200 });
}
