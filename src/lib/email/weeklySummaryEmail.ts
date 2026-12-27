import {
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  EMAIL_THEME as T,
  FONT_MONO,
  LINK,
  emailLayout,
  escapeHtml,
  heading,
} from "@/lib/email/layout";
import type { WeeklySummary } from "@/lib/email/weeklySummary";
import { formatDateRange, formatDuration, formatMoney } from "@/lib/format";
import { SITE_URL } from "@/lib/site";

// Todos los textos del mail, juntos para poder editarlos sin tocar el armado.
//
// Solo totales: ni nombres de clientes ni descripciones. Los montos van adentro
// y nunca en el asunto ni en el preheader, que se ven en la pantalla bloqueada.
const COPY = {
  subject: (hours: string) => `Tu semana: ${hours} h cargadas`,
  subjectEmpty: "Todavía no cargaste horas esta semana",
  preheaderPending: "Mirá cuánto te queda por facturar.",
  preheaderDone: "No te queda nada por facturar.",
  // Espacio duro: que la "h" no quede sola en otro renglón.
  title: (hours: string) => `Esta semana cargaste ${hours}\u00a0h`,
  titleEmpty: "Esta semana todavía no cargaste horas",
  week: (range: string) => `Semana del ${range}`,
  weekHours: "Horas de la semana",
  uninvoicedHours: "Horas sin facturar",
  uninvoicedAmount: "Pendiente de facturar",
  uninvoicedNote: "Suma todas tus horas facturables sin invoice, también las de semanas anteriores.",
  nothingPending: "No tenés horas pendientes de facturar.",
  unrated: (hours: string) => `${hours} h son de clientes sin tarifa y no suman al monto.`,
  unratedLink: "Cargar tarifas",
  logTime: "Cargar horas",
  createInvoice: "Crear invoice",
  why: "Te llega los viernes porque lo activaste en Registruti.",
  settings: "Cambiarlo en Ajustes",
  unsubscribe: "Darme de baja",
};

const URLS = {
  tracker: `${SITE_URL}/tracker`,
  invoice: `${SITE_URL}/invoices?nueva=1`,
  clients: `${SITE_URL}/clients`,
  settings: `${SITE_URL}/settings#resumen-semanal`,
};

/** Una fila del resumen. `total` es la última, separada por una línea como en el invoice. */
function row(label: string, values: string[], total = false): string {
  const border = total ? `border-top:1px solid ${T.slate200};` : "";
  const pad = total ? "padding-top:10px;" : "padding-top:2px;";
  const size = total ? "font-size:16px;line-height:24px;" : "font-size:14px;line-height:22px;";
  const value = values.map((v) => `<div style="white-space:nowrap;">${escapeHtml(v)}</div>`).join("");
  return `<tr>
<th scope="row" align="left" valign="top" style="${border}${pad}${size}padding-bottom:6px;padding-right:16px;font-weight:${total ? 600 : 400};color:${total ? T.slate900 : T.slate500};">${escapeHtml(label)}</th>
<td align="right" valign="top" style="${border}${pad}${size}padding-bottom:6px;color:${T.slate900};${total ? "font-weight:600;" : `font-family:${FONT_MONO};`}">${value}</td>
</tr>`;
}

export function weeklySummaryEmail(
  summary: WeeklySummary,
  { locale, unsubscribeUrl }: { locale: string; unsubscribeUrl: string }
): { subject: string; html: string; text: string } {
  const hours = formatDuration(summary.weekMinutes);
  const empty = summary.weekMinutes === 0;
  const pending = summary.uninvoicedMinutes > 0;
  const amounts = Object.entries(summary.uninvoiced)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => formatMoney(amount, currency, locale));
  const week = COPY.week(formatDateRange(summary.weekStart, summary.weekEnd));
  const title = empty ? COPY.titleEmpty : COPY.title(hours);
  const uninvoicedHours = formatDuration(summary.uninvoicedMinutes);
  const unrated =
    summary.unratedMinutes > 0 ? COPY.unrated(formatDuration(summary.unratedMinutes)) : null;

  const rows = [
    row(COPY.weekHours, [hours]),
    pending ? row(COPY.uninvoicedHours, [uninvoicedHours]) : "",
    amounts.length > 0 ? row(COPY.uninvoicedAmount, amounts, true) : "",
  ].join("");

  const html = emailLayout({
    title,
    preheader: pending ? COPY.preheaderPending : COPY.preheaderDone,
    body: `${heading(title)}
<p style="margin:6px 0 24px;color:${T.slate500};">${escapeHtml(week)}</p>
<table width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
<p style="margin:12px 0 0;font-size:12px;line-height:18px;color:${T.slate500};">${escapeHtml(pending ? COPY.uninvoicedNote : COPY.nothingPending)}</p>
${
  unrated
    ? `<p style="margin:16px 0 0;padding:10px 14px;background-color:${T.amber50};color:${T.amber700};">${escapeHtml(unrated)} <a href="${URLS.clients}" style="color:${T.amber700};text-decoration:underline;white-space:nowrap;">${escapeHtml(COPY.unratedLink)}</a></p>`
    : ""
}
<div style="margin:24px 0 0;"><a href="${URLS.tracker}" style="${BUTTON_PRIMARY}margin:0 8px 8px 0;">${escapeHtml(COPY.logTime)}</a>${
      amounts.length > 0
        ? `<a href="${URLS.invoice}" style="${BUTTON_SECONDARY}margin:0 0 8px;">${escapeHtml(COPY.createInvoice)}</a>`
        : ""
    }</div>`,
    footer: `${escapeHtml(COPY.why)}<br><a href="${URLS.settings}" style="${LINK}">${escapeHtml(COPY.settings)}</a> &middot; <a href="${escapeHtml(unsubscribeUrl)}" style="${LINK}">${escapeHtml(COPY.unsubscribe)}</a>`,
  });

  const text = [
    title,
    week,
    "",
    `${COPY.weekHours}: ${hours}`,
    ...(pending ? [`${COPY.uninvoicedHours}: ${uninvoicedHours}`] : []),
    ...(amounts.length > 0 ? [`${COPY.uninvoicedAmount}: ${amounts.join(" + ")}`] : []),
    pending ? COPY.uninvoicedNote : COPY.nothingPending,
    ...(unrated ? ["", `${unrated} ${COPY.unratedLink}: ${URLS.clients}`] : []),
    "",
    `${COPY.logTime}: ${URLS.tracker}`,
    ...(amounts.length > 0 ? [`${COPY.createInvoice}: ${URLS.invoice}`] : []),
    "",
    COPY.why,
    `${COPY.settings}: ${URLS.settings}`,
    `${COPY.unsubscribe}: ${unsubscribeUrl}`,
  ].join("\n");

  return { subject: empty ? COPY.subjectEmpty : COPY.subject(hours), html, text };
}
