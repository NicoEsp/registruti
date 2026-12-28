import type { NextRequest } from "next/server";
import { LINK } from "@/lib/email/layout";
import { confirmForm, isToken, paragraph, unsubscribePage } from "@/lib/email/unsubscribePage";
import { SITE_URL } from "@/lib/site";
import { getAdminClient } from "@/lib/supabaseAdmin";

// Baja de los mails (resumen semanal y aviso de primera hora) con el link que
// llevan al pie, sin iniciar sesión.
//
// GET solo muestra la confirmación: los antivirus y las bandejas abren los
// links por su cuenta y darían de baja a cualquiera. POST da la baja, desde el
// botón de la página o desde el "Cancelar suscripción" del cliente de mail
// (RFC 8058).

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SETTINGS_URL = `${SITE_URL}/settings#resumen-semanal`;

function invalidLink(): Response {
  return unsubscribePage(
    "Este link no es válido",
    paragraph(`Podés apagar los mails <a href="${SETTINGS_URL}" style="${LINK}">desde Ajustes</a>.`),
    404
  );
}

export async function GET(req: NextRequest) {
  if (!isToken(req.nextUrl.searchParams.get("token") ?? "")) return invalidLink();
  return unsubscribePage(
    "¿Dejar de recibir estos mails?",
    `${paragraph("No te mandamos más el resumen semanal ni recordatorios. Tu cuenta y tus horas quedan igual.")}
${confirmForm("Darme de baja")}`
  );
}

export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  if (!isToken(token)) return invalidLink();

  const { data, error } = await getAdminClient()
    .from("email_settings")
    .update({ enabled: false })
    .eq("unsubscribe_token", token)
    .select("user_id");
  if (error) {
    console.error(`[email] baja: ${error.message}`);
    return unsubscribePage(
      "No pudimos darte de baja",
      paragraph(
        `Probá de nuevo en un rato o apagalos <a href="${SETTINGS_URL}" style="${LINK}">desde Ajustes</a>.`
      ),
      500
    );
  }
  if (data.length === 0) return invalidLink();
  return unsubscribePage(
    "Listo, no te llegan más",
    paragraph(
      `Si cambiás de idea, los volvés a activar <a href="${SETTINGS_URL}" style="${LINK}">en Ajustes</a>.`
    )
  );
}
