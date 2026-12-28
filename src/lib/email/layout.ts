import { SITE_URL } from "@/lib/site";

// Marco común de los mails: el mismo papel que el documento de invoice
// (InvoiceDocument.tsx), con los colores, radios y tipografías de globals.css.
//
// Los valores van repetidos en hex porque los clientes de mail no leen
// variables de CSS ni clases de Tailwind: todo tiene que ir en `style`. La
// prueba (npm run test:email) compara los de marca con globals.css y falla si
// alguien cambia uno solo de los dos lados.
export const EMAIL_THEME = {
  brand600: "#4447aa",
  slate50: "#f8fafc",
  slate200: "#e2e8f0",
  slate300: "#cbd5e1",
  slate500: "#64748b",
  slate700: "#334155",
  slate800: "#1e293b",
  slate900: "#0f172a",
  amber50: "#fffbeb",
  amber700: "#b45309",
  white: "#ffffff",
  radiusPaper: "3px",
  radiusControl: "6px",
} as const;

const T = EMAIL_THEME;

/** Texto corrido: Geist si está instalada, si no la del sistema, como en la app. */
export const FONT_SANS =
  "Geist, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
/** Títulos: Zilla Slab donde el cliente baja fuentes; el resto, el fallback de globals.css. */
export const FONT_DISPLAY = "'Zilla Slab', Rockwell, Georgia, serif";
export const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const BUTTON_BASE = `display:inline-block;border-radius:${T.radiusControl};font-family:${FONT_SANS};font-size:14px;line-height:20px;font-weight:600;text-decoration:none;padding:10px 20px;`;

export const BUTTON_PRIMARY = `${BUTTON_BASE}background-color:${T.brand600};border:1px solid ${T.brand600};color:${T.white};`;
export const BUTTON_SECONDARY = `${BUTTON_BASE}background-color:${T.white};border:1px solid ${T.slate300};color:${T.slate700};`;
export const LINK = `color:${T.brand600};text-decoration:underline;`;

/** Con números de caja alta: los de Zilla Slab por defecto son antiguos y "1:00" se lee mal. */
export function heading(text: string): string {
  return `<h1 style="margin:0;font-variant-numeric:lining-nums;font-feature-settings:'lnum';font-family:${FONT_DISPLAY};font-size:26px;line-height:32px;font-weight:600;letter-spacing:-0.01em;color:${T.slate900};">${escapeHtml(text)}</h1>`;
}

const FOOTER = { settings: "Cambiarlo en Ajustes", unsubscribe: "Darme de baja" };
const SETTINGS_URL = `${SITE_URL}/settings#resumen-semanal`;

/** Pie de todos los mails: por qué llega y cómo dejar de recibirlo. */
export function emailFooter(why: string, unsubscribeUrl: string): { html: string; text: string } {
  return {
    html: `${escapeHtml(why)}<br><a href="${SETTINGS_URL}" style="${LINK}">${FOOTER.settings}</a> &middot; <a href="${escapeHtml(unsubscribeUrl)}" style="${LINK}">${FOOTER.unsubscribe}</a>`,
    text: `${why}\n${FOOTER.settings}: ${SETTINGS_URL}\n${FOOTER.unsubscribe}: ${unsubscribeUrl}`,
  };
}

const HEADER = `color:${T.slate800};font-family:${FONT_SANS};font-size:18px;line-height:30px;font-weight:600;letter-spacing:-0.025em;`;

/**
 * Documento completo. `body` y `footer` son HTML ya armado: todo texto variable
 * que lleven tiene que pasar antes por `escapeHtml`.
 */
export function emailLayout({
  title,
  preheader,
  body,
  footer,
  sender,
}: {
  title: string;
  /** Lo que la bandeja muestra al lado del asunto. */
  preheader?: string;
  body: string;
  footer?: string;
  /** Quién escribe, si no es Registruti: va en lugar de nuestra marca. */
  sender?: string;
}): string {
  // El relleno evita que la bandeja complete el preheader con el resto del mail.
  const hidden = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>`
    : "";
  const header = sender
    ? `<span style="${HEADER}">${escapeHtml(sender)}</span>`
    : `<a href="${SITE_URL}" style="text-decoration:none;${HEADER}"><img src="${SITE_URL}/brand/isotipo.png" width="17" height="30" alt="" style="display:inline-block;vertical-align:middle;border:0;margin-right:8px;"><span style="vertical-align:middle;">Registruti</span></a>`;
  return `<!DOCTYPE html>
<html lang="es" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<title>${escapeHtml(title)}</title>
<style>
@media screen {
  @font-face {
    font-family: 'Zilla Slab';
    font-style: normal;
    font-weight: 600;
    src: url('${SITE_URL}/brand/zilla-slab-600.woff2') format('woff2');
  }
}
:root { color-scheme: light only; }
@media (max-width: 480px) {
  .paper { padding: 24px 20px !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background-color:${T.slate50};-webkit-text-size-adjust:100%;">
<div lang="es" dir="ltr">
${hidden}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${T.slate50};">
<tr>
<td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
<tr>
<td style="padding:0 0 20px;">
${header}
</td>
</tr>
<tr>
<td class="paper" align="left" style="background-color:${T.white};border:1px solid ${T.slate200};border-radius:${T.radiusPaper};padding:32px;font-family:${FONT_SANS};font-size:14px;line-height:22px;color:${T.slate700};">
${body}
</td>
</tr>
${
  footer
    ? `<tr>
<td align="left" style="padding:20px 0 0;font-family:${FONT_SANS};font-size:12px;line-height:18px;color:${T.slate500};">
${footer}
</td>
</tr>`
    : ""
}
</table>
</td>
</tr>
</table>
</div>
</body>
</html>`;
}
