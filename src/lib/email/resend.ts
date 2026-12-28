// Envío de mails por la API de Resend. Sin SDK, igual que con PostHog
// (analyticsServer.ts): es un solo POST. Solo servidor.

/** Dominio verificado en Resend. Sin `replyTo`, las respuestas llegan al contacto de siempre. */
const FROM_ADDRESS = "hola@registruti.app";
const MAX_FROM_NAME = 60;

/** El nombre lo escribe el usuario: sin comillas ni saltos no puede tocar la dirección. */
function from(name?: string): string {
  const clean = name
    ?.replace(/[\p{C}"\\<>]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return `Registruti <${FROM_ADDRESS}>`;
  return `"${Array.from(clean).slice(0, MAX_FROM_NAME).join("").trim()}" <${FROM_ADDRESS}>`;
}

const ATTEMPTS = 3;

export interface EmailMessage {
  to: string;
  /** Nombre de quien manda. Por defecto, Registruti. La dirección no cambia. */
  fromName?: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** Resend descarta por 24 h un segundo envío con la misma clave. */
  idempotencyKey: string;
}

export type SendResult =
  | { ok: true }
  | {
      ok: false;
      /** Se agotó el cupo de la cuenta: no tiene sentido seguir con el resto. */
      quota: boolean;
      /** Resend no acepta este mail (dirección inválida, por ejemplo): reintentar da lo mismo. */
      rejected: boolean;
      /** Algún intento quedó sin respuesta: el mail pudo haber salido igual. */
      uncertain: boolean;
      reason: string;
    };

export function resendConfigured(): boolean {
  return !!process.env.RESEND_API_KEY;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendEmail(message: EmailMessage): Promise<SendResult> {
  // RESEND_BASE_URL solo se define en la prueba, para apuntar a un Resend de mentira.
  const base = process.env.RESEND_BASE_URL ?? "https://api.resend.com";
  let reason = "";
  let uncertain = false;

  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (attempt > 1) await sleep(500 * 2 ** (attempt - 2));

    let res: Response;
    try {
      res = await fetch(`${base}/emails`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "content-type": "application/json",
          "idempotency-key": message.idempotencyKey,
        },
        body: JSON.stringify({
          from: from(message.fromName),
          to: [message.to],
          reply_to: message.replyTo,
          subject: message.subject,
          html: message.html,
          text: message.text,
          headers: message.headers,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      // Red caída o timeout: pudo haber salido igual. La clave evita el duplicado.
      reason = "sin respuesta de Resend";
      uncertain = true;
      continue;
    }
    if (res.ok) return { ok: true };

    // Solo el nombre del error: el mensaje puede traer la dirección.
    const body = (await res.json().catch(() => null)) as { name?: string } | null;
    reason = `${res.status} ${body?.name ?? ""}`.trim();

    // Misma clave y otro contenido: ese mail ya había salido.
    if (body?.name === "invalid_idempotent_request") return { ok: true };
    if (body?.name === "daily_quota_exceeded" || body?.name === "monthly_quota_exceeded") {
      return { ok: false, quota: true, rejected: false, uncertain, reason };
    }
    const retryable =
      res.status === 429 || res.status >= 500 || body?.name === "concurrent_idempotent_requests";
    if (!retryable) {
      // Un 400 también puede ser la clave mal cargada: no es culpa del mail.
      return { ok: false, quota: false, rejected: res.status === 422, uncertain, reason };
    }
  }
  return { ok: false, quota: false, rejected: false, uncertain, reason };
}
