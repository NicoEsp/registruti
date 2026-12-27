import type { NextRequest } from "next/server";
import { BUTTON_PRIMARY, EMAIL_THEME as T, LINK, emailLayout, heading } from "@/lib/email/layout";
import { SITE_URL } from "@/lib/site";
import { getAdminClient } from "@/lib/supabaseAdmin";

// Baja de los mails (resumen semanal y aviso de primera hora) con el link que
// llevan al pie, sin iniciar sesión.
//
// GET solo muestra la confirmación: los antivirus y las bandejas abren los
// links por su cuenta y darían de baja a cualquiera. POST da la baja, desde el
// botón de la página o desde el "Cancelar suscripción" del cliente de mail
// (RFC 8058).
//
// Es HTML propio y no una página de la app para que el token de la URL no
// llegue a PostHog, que guarda la dirección completa de cada vista.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

const BUTTON = `${BUTTON_PRIMARY}cursor:pointer;`;
const SETTINGS_URL = `${SITE_URL}/settings#resumen-semanal`;

function page(title: string, content: string, status = 200): Response {
  const html = emailLayout({ title, body: `${heading(title)}\n${content}` });
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

function paragraph(html: string): string {
  return `<p style="margin:12px 0 0;color:${T.slate700};">${html}</p>`;
}

function invalidLink(): Response {
  return page(
    "Este link no es válido",
    paragraph(`Podés apagar los mails <a href="${SETTINGS_URL}" style="${LINK}">desde Ajustes</a>.`),
    404
  );
}

export async function GET(req: NextRequest) {
  if (!UUID.test(req.nextUrl.searchParams.get("token") ?? "")) return invalidLink();
  // Sin `action`, el formulario vuelve a esta misma URL, con su token.
  return page(
    "¿Dejar de recibir estos mails?",
    `${paragraph("No te mandamos más el resumen semanal ni recordatorios. Tu cuenta y tus horas quedan igual.")}
<form method="post" style="margin:24px 0 0;"><button type="submit" style="${BUTTON}">Darme de baja</button></form>`
  );
}

export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  if (!UUID.test(token)) return invalidLink();

  const { data, error } = await getAdminClient()
    .from("email_settings")
    .update({ enabled: false })
    .eq("unsubscribe_token", token)
    .select("user_id");
  if (error) {
    console.error(`[email] baja: ${error.message}`);
    return page(
      "No pudimos darte de baja",
      paragraph(
        `Probá de nuevo en un rato o apagalos <a href="${SETTINGS_URL}" style="${LINK}">desde Ajustes</a>.`
      ),
      500
    );
  }
  if (data.length === 0) return invalidLink();
  return page(
    "Listo, no te llegan más",
    paragraph(
      `Si cambiás de idea, los volvés a activar <a href="${SETTINGS_URL}" style="${LINK}">en Ajustes</a>.`
    )
  );
}
