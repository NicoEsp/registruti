import type { NextRequest } from "next/server";
import { hasBearer } from "@/lib/cronAuth";
import { firstHourEmail } from "@/lib/email/firstHourEmail";
import { resendConfigured, sendEmail } from "@/lib/email/resend";
import { unsubscribeFor } from "@/lib/email/unsubscribe";
import { getAdminClient } from "@/lib/supabaseAdmin";

// Aviso de primera hora: un mail, una sola vez, a quien creó un cliente hace
// tres horas y nunca cargó tiempo. Lo llama la base cada 10 minutos, solo si hay
// a quién mandarle (first_hour_email_tick, en 20261227000016_first_hour_email.sql).
//
// El secreto lo genera esa migración en `app_config`: no hay nada que cargar en
// Vercel, salvo RESEND_API_KEY, que ya usa el resumen semanal.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Recipient {
  user_id: string;
  email: string;
  unsubscribe_token: string;
}

export async function POST(req: NextRequest) {
  if (!resendConfigured()) return new Response("RESEND_API_KEY no configurada.", { status: 500 });

  const admin = getAdminClient();
  const { data: config, error: configError } = await admin
    .from("app_config")
    .select("value")
    .eq("key", "email_cron_secret")
    .maybeSingle();
  if (configError || !config?.value) {
    return new Response("Falta email_cron_secret en app_config.", { status: 500 });
  }
  if (!hasBearer(req, config.value)) return new Response("No autorizado.", { status: 401 });

  const { data, error } = await admin.rpc("first_hour_email_recipients");
  if (error) {
    return new Response(`No se pudo leer a quién mandarle: ${error.message}`, { status: 500 });
  }

  const result = { sent: 0, failed: 0 };
  // Los errores se registran con el id, nunca con el email. Lo que falla sin
  // marcarse vuelve a salir en la próxima corrida.
  for (const r of (data ?? []) as Recipient[]) {
    const unsubscribe = unsubscribeFor(r.unsubscribe_token);
    const sent = await sendEmail({
      to: r.email,
      ...firstHourEmail(unsubscribe.url),
      headers: unsubscribe.headers,
      idempotencyKey: `first-hour-email/${r.user_id}`,
    });
    if (sent.ok) {
      result.sent++;
    } else {
      console.error(`[first-hour-email] ${r.user_id}: ${sent.reason}`);
      result.failed++;
      if (sent.quota) break;
      if (!sent.rejected) continue;
    }

    const { error: markError } = await admin
      .from("email_settings")
      .update({ first_hour_sent_at: new Date().toISOString() })
      .eq("user_id", r.user_id);
    if (markError) {
      console.error(`[first-hour-email] ${r.user_id}: sin marcar (${markError.message})`);
    }
  }
  return Response.json(result, { status: result.failed > 0 ? 500 : 200 });
}
