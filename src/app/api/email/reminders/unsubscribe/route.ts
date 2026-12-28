import type { NextRequest } from "next/server";
import { confirmForm, isToken, paragraph, unsubscribePage } from "@/lib/email/unsubscribePage";
import { getAdminClient } from "@/lib/supabaseAdmin";

// Baja de los recordatorios de cobro, para el cliente que los recibe. Corta los
// de quien le escribió, no los de otros usuarios.
//
// Como en /api/email/unsubscribe, GET solo confirma y POST da la baja.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function invalidLink(): Response {
  return unsubscribePage(
    "Este link no es válido",
    paragraph("Para dejar de recibir recordatorios, respondé el mail y pedíselo a quien te lo mandó."),
    404
  );
}

export async function GET(req: NextRequest) {
  if (!isToken(req.nextUrl.searchParams.get("token") ?? "")) return invalidLink();
  return unsubscribePage(
    "¿Dejar de recibir recordatorios?",
    `${paragraph("No te llegan más recordatorios de cobro de quien te mandó este mail. Tus invoices siguen disponibles en su link.")}
${confirmForm("No recibir más")}`
  );
}

export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  if (!isToken(token)) return invalidLink();

  const { data, error } = await getAdminClient()
    .from("reminder_recipients")
    .update({ opted_out_at: new Date().toISOString() })
    .eq("unsubscribe_token", token)
    .select("user_id");
  if (error) {
    console.error(`[reminders] baja: ${error.message}`);
    return unsubscribePage("No pudimos darte de baja", paragraph("Probá de nuevo en un rato."), 500);
  }
  if (data.length === 0) return invalidLink();
  return unsubscribePage(
    "Listo, no te llegan más",
    paragraph("Ya no vas a recibir recordatorios de cobro de quien te mandó este mail.")
  );
}
