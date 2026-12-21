"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { capture } from "@/lib/analytics";
import { usePriceCurrency } from "@/components/LifetimePrice";
import { lifetimeAmount } from "@/lib/plan";
import { loginHref, setPostLoginNext } from "@/lib/postLogin";
import { supabase } from "@/lib/supabase";

const UPGRADE_PATH = "/settings?upgrade=1";

/**
 * CTA de Lifetime en /precios. Con sesión, abre el pago en Ajustes. Sin
 * sesión, guarda ese destino y manda a /login: al volver (Google o el mail,
 * en el mismo navegador) el callback retoma /settings?upgrade=1 y de ahí
 * sale solo el checkout de Lemon Squeezy.
 */
export default function LifetimePurchaseButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const started = useRef(false);
  const price = lifetimeAmount(usePriceCurrency());

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setLoggedIn(Boolean(data.session));
    });
    // Volver con el botón atrás puede restaurar la página desde bfcache
    // con el botón todavía deshabilitado.
    function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      started.current = false;
      setBusy(false);
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  function goToLogin() {
    setPostLoginNext(UPGRADE_PATH);
    router.push(loginHref(UPGRADE_PATH));
  }

  async function handleClick() {
    if (busy || started.current) return;
    started.current = true;
    setBusy(true);
    let loggedIn = false;
    try {
      const { data } = await supabase.auth.getSession();
      loggedIn = Boolean(data.session);
    } catch {
      // Sin sesión confirmada, el mismo camino que si no hubiera cuenta.
      capture("lifetime_cta_clicked", { logged_in: false });
      goToLogin();
      return;
    }
    capture("lifetime_cta_clicked", { logged_in: loggedIn });
    if (loggedIn) {
      router.push(UPGRADE_PATH);
      return;
    }
    goToLogin();
  }

  return (
    <div className="mt-8">
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-600 px-6 py-3 text-center text-base font-semibold leading-snug text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
      >
        Desbloquear Lifetime · {price}
      </button>
      <p className="mt-2 text-center text-xs text-slate-500">
        {loggedIn
          ? "Pasás directo al pago en Lemon Squeezy. Pago único, sin suscripción."
          : "Entrás en segundos y pasás directo al pago en Lemon Squeezy. Pago único, sin suscripción."}
      </p>
    </div>
  );
}
