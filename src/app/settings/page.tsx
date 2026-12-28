"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import Modal from "@/components/Modal";
import UpgradeModal from "@/components/UpgradeModal";
import { capture, setUserProperties, unsetUserProperties } from "@/lib/analytics";
import { supabase } from "@/lib/supabase";
import ConfirmDialog from "@/components/ConfirmDialog";
import { showToast } from "@/lib/appEvents";
import {
  CHECKOUT_URL,
  FREE_CLIENT_LIMIT,
  buildCheckoutUrl,
  fetchPlanStatus,
  type PlanStatus,
} from "@/lib/plan";
import { COUNTRIES, countryFor, localeFor, validateTaxId } from "@/lib/countries";
import { setMoneyLocale } from "@/lib/format";
import { LOGO_ACCEPT, fileToLogo } from "@/lib/logo";
import { sha256Hex } from "@/lib/crypto";
import { SITE_URL } from "@/lib/site";

export default function SettingsPage() {
  return (
    <AppShell>
      <Settings />
    </AppShell>
  );
}

function Settings() {
  const [businessName, setBusinessName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [country, setCountry] = useState("");
  const [paymentDetails, setPaymentDetails] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    // `select *` tolera columnas todavía no migradas (ej. country).
    const { data, error: err } = await supabase.from("profiles").select("*").maybeSingle();
    if (err) {
      // Tabla inexistente (migración sin aplicar) u otro error: dejamos el form vacío.
      setError(err.message);
    } else if (data) {
      setBusinessName(data.business_name ?? "");
      setTaxId(data.tax_id ?? "");
      setEmail(data.email ?? "");
      setAddress(data.address ?? "");
      setCountry(data.country ?? "");
      setPaymentDetails(data.payment_details ?? "");
      setError(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const countryConfig = countryFor(country);
  const taxIdLabel = countryConfig?.taxIdLabel ?? "CUIT / ID fiscal";
  const taxIdPlaceholder = countryConfig?.taxIdPlaceholder ?? "20-12345678-9";
  const taxIdOk = validateTaxId(countryConfig, taxId);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setError("No hay sesión activa.");
      setBusy(false);
      return;
    }
    const payload: Record<string, unknown> = {
      user_id: user.id,
      business_name: businessName.trim() || null,
      tax_id: taxId.trim() || null,
      email: email.trim() || null,
      address: address.trim() || null,
      country: country || null,
      payment_details: paymentDetails.trim() || null,
    };
    let { error: err } = await supabase.from("profiles").upsert(payload);
    // Migración 20261023000010 sin aplicar: la columna no existe todavía. Se
    // guarda el resto y se avisa, en vez de dejar Ajustes sin poder guardar.
    let pendingMigration = false;
    if (err && err.message.includes("payment_details")) {
      delete payload.payment_details;
      ({ error: err } = await supabase.from("profiles").upsert(payload));
      pendingMigration = !err;
    }
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    if (pendingMigration) {
      setError(
        "Los datos de pago no se guardaron: falta aplicar la migración 20261023000010 en Supabase. El resto sí."
      );
    }
    // Los montos de toda la app pasan a formatearse con el locale del país.
    setMoneyLocale(localeFor(country || null));
    if (country) setUserProperties({ country });
    else unsetUserProperties("country");
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Ajustes</h1>
      <p className="mb-6 text-sm text-slate-500">
        Datos del emisor que aparecen como <span className="font-medium">“De:”</span> en tus
        invoices, y cómo querés cobrarlos.
      </p>

      {error && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Cargando…</p>
      ) : (
        <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">País</label>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="">Elegir…</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-400">
              Define el tipo de ID fiscal y el formato de los montos.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              Nombre o razón social
            </label>
            <input
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Tu nombre o el de tu negocio"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">{taxIdLabel}</label>
            <input
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              placeholder={taxIdPlaceholder}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
            {!taxIdOk && (
              <p className="mt-1 text-xs text-amber-600">
                El formato no parece un {taxIdLabel} válido (ej. {taxIdPlaceholder}). Se guarda
                igual.
              </p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Email de contacto</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hola@tunegocio.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Dirección</label>
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              placeholder="Calle 123, Ciudad, País"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Datos de pago</label>
            <textarea
              value={paymentDetails}
              onChange={(e) => setPaymentDetails(e.target.value)}
              rows={3}
              placeholder={"Alias: mi.alias.mp\nPayPal: hola@tunegocio.com\nWise: @usuario"}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-400">
              Van al pie de cada invoice (PDF y link público): alias o CBU, PayPal, Wise,
              Payoneer, cripto… lo que uses para cobrar. Una línea por medio.
            </p>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {busy ? "Guardando…" : "Guardar"}
            </button>
            {saved && <span className="text-sm text-emerald-600">Guardado ✓</span>}
          </div>
        </form>
      )}

      <Suspense
        fallback={
          <section className="mt-8">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Plan</h2>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-sm text-slate-400">Cargando…</p>
            </div>
          </section>
        }
      >
        <PlanSection />
      </Suspense>

      <BrandingSection />

      <WeeklyEmailSection />

      <McpSection />

      <AccountSection />
    </div>
  );
}

function PlanSection() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<PlanStatus | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const upgrade = searchParams.get("upgrade") === "1";

  useEffect(() => {
    fetchPlanStatus().then(setStatus);
  }, []);

  // /precios manda acá con ?upgrade=1, con o sin el rodeo por Google o el mail.
  // Solo si el plan gratis está confirmado. Un error de is_pro_self no es eso,
  // y quien ya tiene Lifetime no ve la oferta.
  const confirmedFree = status !== null && status.entitlementKnown && !status.pro;

  useEffect(() => {
    if (!upgrade || !confirmedFree) return;
    // Sin checkout configurado el modal sigue siendo el camino (cae a mailto).
    if (!CHECKOUT_URL) {
      setShowUpgrade(true);
      return;
    }
    setCheckoutBusy(true);
    let cancelled = false;
    supabase.auth.getUser().then(({ data, error }) => {
      if (cancelled) return;
      // getUser no rechaza la promesa ante un error de auth: llega como
      // { error }. Sin usuario no hay a quién vincular el pago.
      if (error || !data.user) {
        setCheckoutBusy(false);
        setShowUpgrade(true);
        return;
      }
      const href = buildCheckoutUrl(data.user.id, data.user.email ?? null);
      capture("checkout_clicked", { reason: "general", location: "settings_upgrade" });
      // Sacamos upgrade=1 antes de salir: Atrás desde Lemon Squeezy no tiene
      // que disparar el pago de nuevo.
      window.history.replaceState(null, "", "/settings");
      window.location.assign(href);
    }).catch(() => {
      if (cancelled) return;
      setCheckoutBusy(false);
      setShowUpgrade(true);
    });
    return () => {
      cancelled = true;
    };
  }, [upgrade, confirmedFree]);

  // Volver con Atrás puede restaurar la página desde bfcache con el aviso de
  // "te estamos llevando" todavía puesto. El botón de compra tiene que volver.
  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) setCheckoutBusy(false);
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-semibold text-slate-700">Plan</h2>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {status === null ? (
          <p className="text-sm text-slate-400">Cargando…</p>
        ) : status.pro ? (
          <div className="flex items-center gap-3">
            <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">
              ★ Lifetime access
            </span>
            <p className="text-sm text-slate-500">
              Tenés clientes ilimitados e invoices sin la marca Registruti. Gracias por bancar el proyecto.
            </p>
          </div>
        ) : !status.entitlementKnown ? (
          <p className="text-sm text-slate-500">
            No pudimos confirmar tu plan. Recargá la página antes de comprar.
          </p>
        ) : checkoutBusy ? (
          <p className="text-sm text-slate-500">
            Te estamos llevando al pago en Lemon Squeezy…
          </p>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium text-slate-700">Plan gratis</p>
              <p className="mt-1 text-sm text-slate-500">
                Usás{" "}
                <span className="font-medium text-slate-700">
                  {status.activeClients === null
                    ? "—"
                    : `${status.activeClients}/${FREE_CLIENT_LIMIT}`}
                </span>{" "}
                clientes activos. Los invoices no tienen tope.
              </p>
            </div>
            <button
              onClick={() => setShowUpgrade(true)}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Desbloquear lifetime access
            </button>
          </div>
        )}
      </div>
      {showUpgrade && confirmedFree && (
        <UpgradeModal reason="general" onClose={() => setShowUpgrade(false)} />
      )}
    </section>
  );
}

/** Logo propio en los invoices. Se guarda al elegirlo, aparte del form de arriba. */
function BrandingSection() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<PlanStatus | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchPlanStatus(),
      supabase.from("profiles").select("logo").maybeSingle(),
    ]).then(([plan, res]) => {
      if (cancelled) return;
      setStatus(plan);
      if (res.error) setError(`No pudimos cargar tu logo: ${res.error.message}`);
      else setLogo(res.data?.logo ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function save(next: string | null) {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw new Error("No hay sesión activa.");
    const { error: err } = await supabase
      .from("profiles")
      .upsert({ user_id: data.user.id, logo: next });
    if (err) throw new Error(`No se pudo guardar el logo: ${err.message}`);
    setLogo(next);
    showToast(next ? "✓ Logo guardado" : "✓ Logo quitado");
  }

  async function run(getLogo: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    try {
      await save(await getLogo());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar el logo.");
    } finally {
      setBusy(false);
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Sin esto, volver a elegir el mismo archivo no dispara el cambio.
    e.target.value = "";
    if (file) run(() => fileToLogo(file));
  }

  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-semibold text-slate-700">Tu marca en los invoices</h2>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {status === null ? (
          <p className="text-sm text-slate-400">Cargando…</p>
        ) : status.pro ? (
          <div className="space-y-4">
            {logo && (
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logo}
                  alt="Tu logo"
                  className="max-h-16 max-w-[11rem] object-contain"
                />
              </div>
            )}
            <p className="text-sm text-slate-500">
              {logo
                ? "Sale en el PDF y en el link público de todos tus invoices, también en los que ya mandaste."
                : "Tus invoices ya salen sin la marca Registruti. Subí tu logo para que aparezca en el PDF y en el link público."}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={inputRef}
                type="file"
                accept={LOGO_ACCEPT}
                onChange={handleFile}
                className="hidden"
                aria-label="Archivo del logo"
              />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={busy}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {busy ? "Guardando…" : logo ? "Cambiar logo" : "Subir logo"}
              </button>
              {logo && (
                <button
                  type="button"
                  onClick={() => run(async () => null)}
                  disabled={busy}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
                >
                  Quitar
                </button>
              )}
              <span className="text-xs text-slate-400">PNG, JPG o WebP</span>
            </div>
          </div>
        ) : !status.entitlementKnown ? (
          <p className="text-sm text-slate-500">
            No pudimos confirmar tu plan. Recargá la página.
          </p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">
              Tus invoices llevan el pie “Hecho con Registruti”. Con el lifetime access salen con
              tu logo y sin nuestra marca.
            </p>
            <button
              type="button"
              onClick={() => setShowUpgrade(true)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Usar mi logo
            </button>
          </div>
        )}
      </div>
      {showUpgrade && <UpgradeModal reason="branding" onClose={() => setShowUpgrade(false)} />}
    </section>
  );
}

interface McpToken {
  id: string;
  name: string | null;
  created_at: string;
  last_used_at: string | null;
}

interface McpGrant {
  id: string;
  client_name: string;
  scope: string;
  created_at: string;
  last_used_at: string | null;
}

const MCP_ENDPOINT = `${SITE_URL}/api/mcp`;

/** Genera un token opaco de 256 bits: "reg_" + 64 chars hex. */
function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `reg_${hex}`;
}

function usageLabel(createdAt: string, lastUsedAt: string | null): string {
  const created = new Date(createdAt).toLocaleDateString();
  return lastUsedAt
    ? `Conectada el ${created} · último uso ${new Date(lastUsedAt).toLocaleDateString()}`
    : `Conectada el ${created} · sin usar todavía`;
}

function McpSection() {
  const [grants, setGrants] = useState<McpGrant[]>([]);
  const [tokens, setTokens] = useState<McpToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null); // token recién creado (se muestra una vez)
  const [showTokens, setShowTokens] = useState(false);
  const [deleting, setDeleting] = useState<
    { kind: "grant"; item: McpGrant } | { kind: "token"; item: McpToken } | null
  >(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [grantsRes, tokensRes] = await Promise.all([
      supabase
        .from("oauth_grants")
        .select("id, client_name, scope, created_at, last_used_at")
        .order("created_at", { ascending: false }),
      // Los access tokens del flujo OAuth también viven en mcp_tokens (con
      // grant_id); acá solo van los personales.
      supabase
        .from("mcp_tokens")
        .select("id, name, created_at, last_used_at")
        .is("grant_id", null)
        .order("created_at", { ascending: false }),
    ]);
    const err = grantsRes.error ?? tokensRes.error;
    if (err) setError(err.message);
    else {
      setGrants(grantsRes.data as McpGrant[]);
      setTokens(tokensRes.data as McpToken[]);
      if ((tokensRes.data ?? []).length > 0) setShowTokens(true);
      setError(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function copyEndpoint() {
    try {
      await navigator.clipboard.writeText(MCP_ENDPOINT);
      showToast("✓ URL copiada");
    } catch {
      /* clipboard bloqueado */
    }
  }

  async function handleCreate() {
    setCreating(true);
    setError(null);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setError("No hay sesión activa.");
      setCreating(false);
      return;
    }
    const token = generateToken();
    const token_hash = await sha256Hex(token);
    const { error: err } = await supabase
      .from("mcp_tokens")
      .insert({ user_id: user.id, token_hash, name: name.trim() || null });
    setCreating(false);
    if (err) {
      setError(err.message);
      return;
    }
    setFresh(token);
    setName("");
    load();
  }

  async function confirmDelete() {
    if (!deleting) return;
    const table = deleting.kind === "grant" ? "oauth_grants" : "mcp_tokens";
    const { error: err } = await supabase.from(table).delete().eq("id", deleting.item.id);
    const kind = deleting.kind;
    setDeleting(null);
    if (err) setError(err.message);
    else {
      showToast(kind === "grant" ? "✓ App desconectada" : "✓ Token revocado");
      load();
    }
  }

  return (
    <section className="mt-8">
      <h2 className="mb-1 text-sm font-semibold text-slate-700">
        Conexión con Claude y otros asistentes (MCP)
      </h2>
      <p className="mb-3 text-xs text-slate-500">
        Cargá horas y consultá cómo vas hablándole a Claude (web, escritorio o celular), Claude
        Code, Cursor u otro cliente MCP.{" "}
        <Link href="/blog/mcp" className="text-brand-600 hover:underline">
          Ver la guía paso a paso
        </Link>
        .
      </p>

      <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        )}

        <div>
          <p className="text-sm font-medium text-slate-700">Conectar una app</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            En Claude: <strong>Ajustes → Conectores → Agregar conector personalizado</strong>, pegá
            esta URL y, cuando te lo pida, autorizá el acceso con tu cuenta. En Claude Code:{" "}
            <code className="font-mono">claude mcp add --transport http registruti {MCP_ENDPOINT}</code>{" "}
            y después <code className="font-mono">/mcp</code> para autorizar.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-xs text-slate-800">
              {MCP_ENDPOINT}
            </code>
            <button
              onClick={copyEndpoint}
              className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Copiar
            </button>
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-slate-700">Apps conectadas</p>
          {loading ? (
            <p className="mt-1 text-sm text-slate-400">Cargando…</p>
          ) : grants.length === 0 ? (
            <p className="mt-1 text-sm text-slate-400">
              Todavía no conectaste ninguna app. Cuando autorices una desde Claude u otro cliente,
              aparece acá.
            </p>
          ) : (
            <ul className="mt-1 divide-y divide-slate-100">
              {grants.map((g) => (
                <li key={g.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {g.client_name}
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-normal text-slate-500">
                        {g.scope.includes("write") ? "Lectura y carga de horas" : "Solo lectura"}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">{usageLabel(g.created_at, g.last_used_at)}</p>
                  </div>
                  <button
                    onClick={() => setDeleting({ kind: "grant", item: g })}
                    className="shrink-0 rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    Desconectar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-slate-100 pt-4">
          <button
            onClick={() => setShowTokens((v) => !v)}
            className="text-xs font-medium text-slate-600 hover:text-slate-900"
            aria-expanded={showTokens}
          >
            {showTokens ? "▾" : "▸"} Tokens personales (para clientes sin OAuth)
          </button>

          {showTokens && (
            <div className="mt-3 space-y-4">
              <p className="text-xs text-slate-500">
                Para clientes que no saben autorizar solos, como el archivo de configuración de
                Claude Desktop o un script propio: se manda como{" "}
                <code className="font-mono">Authorization: Bearer &lt;token&gt;</code>. Da acceso
                total a tus datos y no vence: tratalo como una contraseña.
              </p>

              {fresh && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs font-medium text-emerald-800">
                    Token nuevo — copialo ahora, no se vuelve a mostrar:
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded border border-emerald-200 bg-white px-2 py-1.5 font-mono text-xs">
                      {fresh}
                    </code>
                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(fresh);
                          showToast("✓ Token copiado");
                        } catch {
                          /* clipboard bloqueado: el token sigue visible para copiarlo a mano */
                        }
                      }}
                      className="shrink-0 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      Copiar
                    </button>
                  </div>
                  <button
                    onClick={() => setFresh(null)}
                    className="mt-2 text-xs text-emerald-700 underline"
                  >
                    Ya lo guardé
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-40 flex-1">
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    Nombre del token (opcional)
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Claude Desktop"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <button
                  onClick={handleCreate}
                  disabled={creating}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {creating ? "Generando…" : "Generar token"}
                </button>
              </div>

              {loading ? null : tokens.length === 0 ? (
                <p className="text-sm text-slate-400">Todavía no generaste ningún token.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {tokens.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{t.name || "Sin nombre"}</p>
                        <p className="text-xs text-slate-500">
                          Creado {new Date(t.created_at).toLocaleDateString()}
                          {t.last_used_at
                            ? ` · último uso ${new Date(t.last_used_at).toLocaleDateString()}`
                            : " · sin usar"}
                        </p>
                      </div>
                      <button
                        onClick={() => setDeleting({ kind: "token", item: t })}
                        className="shrink-0 rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Revocar token"
                      >
                        🗑
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {deleting && (
        <ConfirmDialog
          title={deleting.kind === "grant" ? "Desconectar app" : "Revocar token"}
          message={
            deleting.kind === "grant"
              ? `${deleting.item.client_name} va a dejar de tener acceso a tu cuenta. Podés volver a conectarla cuando quieras.`
              : `Se va a revocar "${deleting.item.name || "Sin nombre"}". Cualquier cliente MCP que lo use dejará de tener acceso.`
          }
          confirmLabel={deleting.kind === "grant" ? "Desconectar" : "Revocar"}
          danger
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </section>
  );
}

/**
 * Resumen semanal por mail (/api/cron/weekly-email). Viene activo; apagarlo acá
 * también corta el aviso de primera hora. Se guarda al tocar el check, sin botón.
 */
function WeeklyEmailSection() {
  const [email, setEmail] = useState<string | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null); // null = cargando
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
    supabase
      .from("email_settings")
      .select("enabled")
      .maybeSingle()
      .then(({ data, error: err }) => {
        if (err) setError("No pudimos cargar esta opción. Recargá la página para probar de nuevo.");
        // Sin fila todavía: nunca lo tocó, y viene activo.
        else setEnabled(data?.enabled ?? true);
      });
  }, []);

  async function handleChange(next: boolean) {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc("set_weekly_email", { p_enabled: next });
    setBusy(false);
    if (err) {
      setError("No se guardó el cambio. Probá de nuevo.");
      return;
    }
    setEnabled(next);
    showToast(next ? "Resumen semanal activado" : "Resumen semanal desactivado");
  }

  return (
    <section id="resumen-semanal" className="mt-8 scroll-mt-20">
      <h2 className="mb-3 text-sm font-semibold text-slate-700">Resumen semanal</h2>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {error && (
          <p role="alert" className="mb-3 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-700">
            {error}
          </p>
        )}
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={enabled ?? false}
            disabled={enabled === null || busy}
            onChange={(e) => handleChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-brand-600"
          />
          <span className="min-w-0 text-sm">
            <span className="block font-medium text-slate-700">
              Recibir un mail los viernes con mis horas
            </span>
            <span className="mt-1 block break-words text-slate-500">
              Cuántas horas cargaste en la semana y cuánto tenés pendiente de facturar. Solo
              totales, sin nombres de clientes.{email && ` Llega a ${email}.`} Si lo apagás,
              tampoco te mandamos recordatorios.
            </span>
          </span>
        </label>
      </div>
    </section>
  );
}

function AccountSection() {
  const [email, setEmail] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-semibold text-slate-700">Cuenta</h2>
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {email && <p className="truncate text-sm text-slate-500">{email}</p>}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setChangingPassword(true)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
          >
            Cambiar contraseña
          </button>
          <button
            onClick={() => supabase.auth.signOut()}
            className="rounded-lg border border-red-200 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
      {changingPassword && <PasswordModal onClose={() => setChangingPassword(false)} />}
    </section>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    showToast("✓ Contraseña actualizada");
    onClose();
  }

  return (
    <Modal title="Cambiar contraseña" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">
            Nueva contraseña
          </label>
          <input
            type="password"
            autoFocus
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">
            Repetir contraseña
          </label>
          <input
            type="password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy || !password || !confirmation}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {busy ? "Guardando…" : "Actualizar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
