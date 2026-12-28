"use client";

import { useEffect, useState } from "react";
import Modal from "@/components/Modal";
import { supabase } from "@/lib/supabase";
import LifetimePrice from "@/components/LifetimePrice";
import {
  buildCheckoutUrl,
  CHECKOUT_URL,
  FREE_CLIENT_LIMIT,
} from "@/lib/plan";
import { capture } from "@/lib/analytics";

type Reason = "clients" | "branding" | "reminders" | "general";

const COPY: Record<Reason, { title: string; blocked: string }> = {
  clients: {
    title: "Llegaste al límite de clientes",
    blocked: `El plan gratis incluye hasta ${FREE_CLIENT_LIMIT} clientes activos. Podés archivar uno para liberar lugar, o desbloquear clientes ilimitados de por vida.`,
  },
  branding: {
    title: "Invoices con tu marca",
    blocked:
      "En el plan gratis, los invoices llevan el pie “Hecho con Registruti”. Con el lifetime access van con tu logo y sin nuestra marca.",
  },
  reminders: {
    title: "Recordatorios de cobro",
    blocked:
      "Con el lifetime access, tu cliente recibe un mail antes del vencimiento, ese día y una semana después, hasta que marques el invoice como pagado.",
  },
  general: {
    title: "Registruti, para siempre",
    blocked: `El plan gratis incluye hasta ${FREE_CLIENT_LIMIT} clientes activos. Desbloqueá clientes ilimitados de por vida con un único pago.`,
  },
};

const BENEFITS = [
  "Clientes ilimitados",
  "Tu logo en los invoices, sin la marca Registruti",
  "Recordatorios de cobro por email a tus clientes",
  "Un único pago, acceso para siempre — sin suscripción",
  "Mejoras de las funciones incluidas",
];

/**
 * Paywall del lifetime access. Se abre cuando el usuario topa un límite del
 * plan gratis. El CTA lleva al checkout de LemonSqueezy con el user_id y el
 * email precargados (así el webhook activa al usuario correcto). Si no hay
 * checkout configurado, cae a un mailto de contacto.
 */
export default function UpgradeModal({
  reason,
  onClose,
}: {
  reason: Reason;
  onClose: () => void;
}) {
  const copy = COPY[reason];
  const [href, setHref] = useState<string | null>(null);

  // El motivo separa "topó clientes" del clic voluntario: son intenciones
  // distintas y convierten distinto.
  useEffect(() => {
    capture("paywall_shown", { reason });
  }, [reason]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setHref(buildCheckoutUrl(data.user?.id ?? null, data.user?.email ?? null));
    });
  }, []);

  const external = Boolean(CHECKOUT_URL);

  return (
    <Modal title="Lifetime access" onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <p className="font-medium">{copy.title}</p>
          <p className="mt-1 text-amber-700">{copy.blocked}</p>
        </div>

        <div className="rounded-lg border-2 border-brand-100 bg-brand-50 px-4 py-3">
          <p className="text-center text-xs font-medium uppercase tracking-wide text-brand-600">
            Pago único, sin suscripción
          </p>
          <div className="mt-2">
            <LifetimePrice align="center" />
          </div>
          <p className="mt-1 text-center text-xs text-slate-600">
            Acceso de por vida, con mejoras de las funciones incluidas
          </p>
        </div>

        <ul className="space-y-2">
          {BENEFITS.map((b) => (
            <li key={b} className="flex items-start gap-2 text-sm text-slate-700">
              <span className="mt-0.5 text-emerald-600">✓</span>
              <span>{b}</span>
            </li>
          ))}
        </ul>

        <a
          href={href ?? "#"}
          // `pointer-events-none` frena el mouse pero no el Enter del teclado:
          // sin esto, activar el CTA antes de que resuelva la URL contaría un
          // clic al checkout que nunca pasó y navegaría a "#".
          onClick={(event) => {
            if (href === null) {
              event.preventDefault();
              return;
            }
            capture("checkout_clicked", { reason, location: "paywall_modal" });
          }}
          aria-disabled={href === null}
          target={external ? "_blank" : undefined}
          rel={external ? "noopener noreferrer" : undefined}
          className={`block w-full rounded-lg bg-brand-600 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-brand-700 ${
            href === null ? "pointer-events-none opacity-60" : ""
          }`}
        >
          Desbloquear lifetime access
        </a>

        <button
          onClick={onClose}
          className="block w-full text-center text-xs text-slate-400 hover:text-slate-600"
        >
          Ahora no
        </button>
      </div>
    </Modal>
  );
}
