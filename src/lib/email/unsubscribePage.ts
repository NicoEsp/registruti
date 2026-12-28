import { BUTTON_PRIMARY, EMAIL_THEME as T, emailLayout, heading } from "@/lib/email/layout";

// Páginas de baja de los mails. Son HTML propio y no páginas de la app para que
// el token de la URL no llegue a PostHog, que guarda la dirección completa de
// cada vista.

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function isToken(token: string): boolean {
  return UUID.test(token);
}

/** `content` es HTML ya armado. */
export function unsubscribePage(title: string, content: string, status = 200): Response {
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

export function paragraph(html: string): string {
  return `<p style="margin:12px 0 0;color:${T.slate700};">${html}</p>`;
}

/** Sin `action`, el formulario vuelve a la misma URL, con su token. */
export function confirmForm(label: string): string {
  return `<form method="post" style="margin:24px 0 0;"><button type="submit" style="${BUTTON_PRIMARY}cursor:pointer;">${label}</button></form>`;
}
