"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  ANALYTICS_ENABLED,
  capturePageview,
  identifyUser,
  initAnalytics,
  resetAnalytics,
} from "@/lib/analytics";
import { rememberInternalPath } from "@/lib/postLogin";

/**
 * Arranca PostHog y lo mantiene al día con la navegación y la sesión.
 *
 * Va en el layout raíz, así cubre marketing y app con la misma instalación: el
 * embudo "visita la landing → se registra → carga horas → factura" necesita que
 * sea el mismo usuario anónimo el que después se identifica.
 *
 * Si no hay key configurada no monta nada.
 */
export default function PostHogProvider() {
  useEffect(() => {
    initAnalytics();
  }, []);

  // La sesión de Supabase manda: cada vez que hay usuario lo identificamos, y
  // al salir cortamos el vínculo para no atribuirle a una cuenta lo que hace la
  // siguiente en el mismo browser.
  useEffect(() => {
    if (!ANALYTICS_ENABLED) return;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        identifyUser({
          id: session.user.id,
          email: session.user.email,
          created_at: session.user.created_at,
          provider:
            typeof session.user.app_metadata?.provider === "string"
              ? session.user.app_metadata.provider
              : null,
        });
      } else if (event === "SIGNED_OUT") {
        resetAnalytics();
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // useSearchParams obliga a un límite de Suspense: sin él, toda página que
  // monte este componente se vuelve dinámica y las estáticas del marketing
  // dejarían de prerenderizarse. Se monta aunque no haya key de PostHog: igual
  // guarda el path anterior, que es lo que usa `login_google_clicked`.
  return (
    <Suspense fallback={null}>
      <PageviewTracker />
    </Suspense>
  );
}

/**
 * Un `$pageview` por navegación. Con el App Router los cambios de ruta no
 * recargan la página, así que el pageview automático de posthog-js solo
 * contaría la primera vista de la sesión.
 */
function PageviewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!pathname) return;
    const query = searchParams.toString();
    const path = `${pathname}${query ? `?${query}` : ""}`;
    rememberInternalPath(path);
    capturePageview(`${window.location.origin}${path}`);
  }, [pathname, searchParams]);

  return null;
}
