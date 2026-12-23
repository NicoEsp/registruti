"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  isSafeNextPath,
  loginPageViewProps,
  magicLinkRedirectTo,
  peekPostLoginNext,
  setPostLoginNext,
} from "@/lib/postLogin";
import { capture } from "@/lib/analytics";
import { useMetaInAppBrowser } from "@/lib/inAppBrowser";
import { LIFETIME_PRICE_ARS } from "@/lib/plan";
import Logo from "@/components/Logo";
import Wordmark from "@/components/Wordmark";

/** Misma ventana que el rate limit de magic link de Supabase (un envío por minuto). */
const RESEND_COOLDOWN_S = 60;

function rememberNext(): void {
  const next = new URLSearchParams(window.location.search).get("next");
  if (isSafeNextPath(next)) setPostLoginNext(next);
}

function magicLinkError(err: { message: string; code?: string; status?: number }): string {
  const code = err.code ?? "";
  const message = err.message.toLowerCase();
  if (code === "over_email_send_rate_limit" || err.status === 429 || message.includes("rate limit")) {
    return "Demasiados envíos. Esperá un minuto y probá de nuevo.";
  }
  if (code === "email_address_not_authorized" || message.includes("not authorized")) {
    return "No pudimos mandar el link a ese mail. Probá con Google.";
  }
  if (message.includes("redirect")) {
    return "No se pudo armar el link. Probá de nuevo o entrá con Google.";
  }
  return "No se pudo mandar el link. Probá de nuevo o entrá con Google.";
}

export default function LoginForm({ initialBuyingLifetime }: { initialBuyingLifetime: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  // Si el login lo disparó la pantalla de autorización del MCP (Claude u otro
  // cliente), avisamos que al entrar se retoma ahí.
  const [connectingApp, setConnectingApp] = useState(false);
  // El copy sigue el `next` de la URL, no un destino viejo en localStorage:
  // /login sin query tiene que seguir siendo el alta normal.
  const buyingLifetime = initialBuyingLifetime;
  const inAppBrowser = useMetaInAppBrowser();

  useEffect(() => {
    // El query tiene que quedar guardado antes del redirect: la callback de
    // Google no lo lleva en la URL. El magic link sí, pero solo para el pago del
    // Lifetime (`magicLinkRedirectTo`); el resto sigue si se abre en este navegador.
    rememberNext();
    const stored = peekPostLoginNext() ?? "";
    setConnectingApp(stored.startsWith("/oauth/"));
    capture("login_page_viewed", loginPageViewProps(window.location.search));
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((current) => current - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleGoogle() {
    setError(null);
    setGoogleBusy(true);
    rememberNext();
    capture("login_google_clicked", { from: loginPageViewProps(window.location.search).from });
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    // Si arranca el redirect no volvemos acá; solo manejamos el error inmediato.
    if (err) {
      setError(err.message);
      setGoogleBusy(false);
    }
  }

  async function sendMagicLink(resend: boolean) {
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError("Ingresá un mail válido.");
      return;
    }
    setError(null);
    setEmailBusy(true);
    rememberNext();
    const { error: err } = await supabase.auth.signInWithOtp({
      email: address,
      options: {
        emailRedirectTo: magicLinkRedirectTo(window.location.origin, window.location.search),
        shouldCreateUser: true,
      },
    });
    setEmailBusy(false);
    if (err) {
      setError(magicLinkError(err));
      if (err.code === "over_email_send_rate_limit" || err.status === 429) setCooldown(RESEND_COOLDOWN_S);
      return;
    }
    capture("login_email_submitted", { resend });
    setSentTo(address);
    setCooldown(RESEND_COOLDOWN_S);
  }

  const lifetimePrice = `ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")}`;

  const googleBlock = (
    <button
      key="google"
      type="button"
      onClick={handleGoogle}
      disabled={googleBusy || emailBusy}
      className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.15-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
        />
        <path
          fill="#FBBC05"
          d="M5.85 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.67-2.84Z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.67 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
        />
      </svg>
      {googleBusy ? "Redirigiendo…" : "Continuar con Google"}
    </button>
  );

  const dividerBlock = (
    <div key="divider" className="my-4 flex items-center gap-3 text-xs text-slate-400">
      <span className="h-px flex-1 bg-slate-200" />
      o
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  );

  const mailBlock = sentTo ? (
    <div key="mail">
      <p className="text-base font-medium text-slate-900">Revisá tu mail</p>
      <p className="mt-1 text-sm text-slate-600">
        Te mandamos un link a <span className="font-medium text-slate-800">{sentTo}</span>.
        {buyingLifetime
          ? " Abrilo y seguís directo al pago en Lemon Squeezy."
          : " Abrilo en este mismo navegador para seguir donde estabas."}
      </p>
      <p className="mt-2 text-xs text-slate-400">Si no llega, revisá el spam.</p>
      <button
        type="button"
        onClick={() => sendMagicLink(true)}
        disabled={emailBusy || cooldown > 0}
        className="mt-4 flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-300 bg-white py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
      >
        {emailBusy ? "Enviando…" : cooldown > 0 ? `Reenviar en ${cooldown} s` : "Reenviar"}
      </button>
      <button
        type="button"
        onClick={() => {
          setSentTo(null);
          setError(null);
        }}
        className="mt-3 w-full text-center text-xs text-slate-500 hover:text-slate-700 hover:underline"
      >
        Usar otro mail
      </button>
    </div>
  ) : (
    <form
      key="mail"
      onSubmit={(event) => {
        event.preventDefault();
        void sendMagicLink(false);
      }}
    >
      <label htmlFor="login-email" className="text-sm font-medium text-slate-700">
        Mail
      </label>
      <input
        id="login-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="tu@email.com"
        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
      />
      <button
        type="submit"
        disabled={emailBusy || googleBusy}
        className="mt-3 flex min-h-11 w-full items-center justify-center rounded-lg bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
      >
        {emailBusy ? "Enviando…" : "Mandame el link"}
      </button>
    </form>
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2">
          <Logo size={40} />
          <Wordmark className="text-2xl text-slate-800" />
        </div>
        <div className="rounded-xl bg-white p-6 shadow-sm">
          {buyingLifetime ? (
            <>
              <p className="text-xs font-medium tracking-wide text-brand-600">
                Paso 1 de 2
              </p>
              <h1 className="mt-1 text-lg font-semibold">
                Desbloqueá Lifetime Access
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {lifetimePrice}, pago único.
              </p>
              <p className="mt-2 mb-5 text-sm text-slate-500">
                Entrá con Google o tu mail para vincular el acceso a tu cuenta.
                Enseguida pasás directo al pago en Lemon Squeezy.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-lg font-semibold">Creá tu cuenta gratis</h1>
              <p className="mt-1 text-sm text-slate-600">
                Gratis, sin tarjeta. Tu primer invoice en 2 minutos.
              </p>
              <p className="mt-2 mb-5 text-sm text-slate-500">
                <Link
                  href="/invoice-de-ejemplo"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 hover:decoration-brand-700"
                >
                  Mirá un invoice de ejemplo
                </Link>{" "}
                antes de registrarte.
              </p>
            </>
          )}

          {connectingApp && (
            <p className="mb-4 rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-xs text-brand-800">
              Estás conectando una app a tu cuenta de Registruti. Entrá y seguís con la
              autorización.
            </p>
          )}

          {inAppBrowser && (
            <p className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Desde Instagram o Facebook te conviene entrar por mail: Google suele bloquear el
              ingreso en este navegador.
            </p>
          )}

          {/* Con key, React mueve los bloques sin remontar el input del mail. */}
          {inAppBrowser ? [mailBlock, dividerBlock, googleBlock] : [googleBlock, dividerBlock, mailBlock]}

          {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        </div>

        <p className="mt-4 text-center text-xs text-slate-400">
          Al continuar aceptás los{" "}
          <Link href="/terms" className="hover:text-slate-600 hover:underline">
            Términos
          </Link>{" "}
          y la{" "}
          <Link href="/privacy" className="hover:text-slate-600 hover:underline">
            Política de privacidad
          </Link>
          .
        </p>

        <p className="mt-3 text-center">
          <Link href="/" className="text-xs text-slate-600 hover:text-slate-700 hover:underline">
            Volver
          </Link>
        </p>
      </div>
    </div>
  );
}
