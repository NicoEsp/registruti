import { BUTTON_PRIMARY, emailFooter, emailLayout, escapeHtml, heading } from "@/lib/email/layout";
import { SITE_URL } from "@/lib/site";

// Todos los textos del aviso de primera hora. Sin el nombre del cliente, igual
// que en el resumen semanal.
const COPY = {
  subject: "Cargá tu primera hora",
  preheader: "Ya tenés el cliente creado.",
  title: "Te falta cargar la primera hora",
  body: "Ya creaste un cliente. Cargale el tiempo que le dedicaste hoy o en los últimos días y Registruti suma las horas y lo que tenés para facturar.",
  how: "Solo hace falta la duración: 1:30, 90m o 2h.",
  logTime: "Cargar horas",
  why: "Te llega una sola vez, porque creaste un cliente en Registruti y todavía no cargaste horas.",
};

/** Abre el registro rápido apenas carga la app. */
const LOG_TIME_URL = `${SITE_URL}/tracker?registrar=1`;

export function firstHourEmail(unsubscribeUrl: string): {
  subject: string;
  html: string;
  text: string;
} {
  const footer = emailFooter(COPY.why, unsubscribeUrl);
  const html = emailLayout({
    title: COPY.title,
    preheader: COPY.preheader,
    body: `${heading(COPY.title)}
<p style="margin:12px 0 0;">${escapeHtml(COPY.body)}</p>
<p style="margin:12px 0 0;">${escapeHtml(COPY.how)}</p>
<div style="margin:24px 0 0;"><a href="${LOG_TIME_URL}" style="${BUTTON_PRIMARY}">${escapeHtml(COPY.logTime)}</a></div>`,
    footer: footer.html,
  });
  const text = [
    COPY.title,
    "",
    COPY.body,
    COPY.how,
    "",
    `${COPY.logTime}: ${LOG_TIME_URL}`,
    "",
    footer.text,
  ].join("\n");
  return { subject: COPY.subject, html, text };
}
