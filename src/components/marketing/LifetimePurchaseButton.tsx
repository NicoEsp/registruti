"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { capture } from "@/lib/analytics";
import { LIFETIME_PRICE_ARS } from "@/lib/plan";
import { setPostLoginNext } from "@/lib/postLogin";
import { supabase } from "@/lib/supabase";

const UPGRADE_PATH = "/settings?upgrade=1";

/**
 * CTA de Lifetime en /precios. Con sesión, abre el pago en Ajustes. Sin
 * sesión, guarda ese destino y manda a /login: al volver de Google el
 * callback retoma /settings?upgrade=1.
 */
export default function LifetimePurchaseButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const price = LIFETIME_PRICE_ARS.toLocaleString("es-AR");

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    const { data } = await supabase.auth.getSession();
    const loggedIn = Boolean(data.session);
    capture("lifetime_cta_clicked", { logged_in: loggedIn });
    if (loggedIn) {
      router.push(UPGRADE_PATH);
      return;
    }
    setPostLoginNext(UPGRADE_PATH);
    router.push(`/login?next=${encodeURIComponent(UPGRADE_PATH)}`);
  }

  return (
    <div className="mt-8">
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-6 py-3 text-center text-base font-semibold text-white shadow-sm hover:from-indigo-700 hover:to-indigo-600 disabled:opacity-60"
      >
        Desbloquear Lifetime · ARS {price}
      </button>
      <p className="mt-2 text-center text-xs text-slate-500">
        Entrás con Google y te llevamos directo al pago.
      </p>
    </div>
  );
}
