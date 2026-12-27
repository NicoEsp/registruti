import { SITE_URL } from "@/lib/site";

/** Link de baja de un mail y los headers para el botón del cliente de mail (RFC 8058). */
export function unsubscribeFor(token: string): { url: string; headers: Record<string, string> } {
  const url = `${SITE_URL}/api/email/unsubscribe?token=${token}`;
  return {
    url,
    headers: {
      "List-Unsubscribe": `<${url}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
