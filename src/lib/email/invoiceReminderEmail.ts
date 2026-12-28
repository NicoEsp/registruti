import {
  BUTTON_PRIMARY,
  EMAIL_THEME as T,
  LINK,
  emailLayout,
  escapeHtml,
  heading,
} from "@/lib/email/layout";
import { formatMoney, formatShortDate } from "@/lib/format";
import { SITE_URL } from "@/lib/site";

/** Lo que devuelve claim_invoice_reminder. */
export interface InvoiceReminder {
  send_id: string;
  email: string;
  client_name: string;
  business_name: string;
  reply_to: string | null;
  country: string | null;
  invoice_number: string;
  due_date: string;
  total_amount: number;
  currency: string;
  share_token: string;
  unsubscribe_token: string;
}

// Textos del mail. Lo recibe el cliente en nombre del usuario, así que no lleva
// la marca Registruti. El monto va adentro, nunca en el asunto.
const COPY = {
  upcoming: (invoice: string, date: string) => `El invoice ${invoice} vence el ${date}`,
  today: (invoice: string) => `El invoice ${invoice} vence hoy`,
  overdue: (invoice: string, date: string) => `El invoice ${invoice} venció el ${date}`,
  hello: (name: string) => `Hola, ${name}:`,
  amount: (business: string, amount: string) =>
    `Te escribimos por el invoice de ${business} por ${amount}. En el link están el detalle y los datos de pago.`,
  view: "Ver invoice",
  paid: (business: string) =>
    `Si ya lo pagaste, podés ignorar este mail. Si tenés una duda, respondé y le llega a ${business}.`,
  why: (business: string) => `Recordatorio automático de ${business}.`,
  unsubscribe: "No recibir más recordatorios",
};

export function invoiceReminderEmail(
  r: InvoiceReminder,
  { today, locale, unsubscribeUrl }: { today: string; locale: string; unsubscribeUrl: string }
): { subject: string; html: string; text: string } {
  const date = formatShortDate(r.due_date);
  // Por la fecha y no por la etapa: un reintento puede salir al día siguiente.
  const title =
    r.due_date > today
      ? COPY.upcoming(r.invoice_number, date)
      : r.due_date === today
        ? COPY.today(r.invoice_number)
        : COPY.overdue(r.invoice_number, date);
  const url = `${SITE_URL}/i/${r.share_token}`;
  const hello = COPY.hello(r.client_name);
  const amount = COPY.amount(r.business_name, formatMoney(r.total_amount, r.currency, locale));
  const paid = COPY.paid(r.business_name);
  const why = COPY.why(r.business_name);
  const paragraph = (text: string) => `<p style="margin:16px 0 0;">${escapeHtml(text)}</p>`;

  const html = emailLayout({
    title,
    sender: r.business_name,
    body: `${heading(title)}
${paragraph(hello)}
${paragraph(amount)}
<div style="margin:24px 0 0;"><a href="${url}" style="${BUTTON_PRIMARY}">${COPY.view}</a></div>
<p style="margin:24px 0 0;color:${T.slate500};">${escapeHtml(paid)}</p>`,
    footer: `${escapeHtml(why)}<br><a href="${escapeHtml(unsubscribeUrl)}" style="${LINK}">${COPY.unsubscribe}</a>`,
  });
  const text = [
    title,
    "",
    hello,
    "",
    amount,
    "",
    `${COPY.view}: ${url}`,
    "",
    paid,
    "",
    why,
    `${COPY.unsubscribe}: ${unsubscribeUrl}`,
  ].join("\n");

  return { subject: `${title} (${r.business_name})`, html, text };
}
