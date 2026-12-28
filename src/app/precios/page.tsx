import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/marketing/SiteHeader";
import SiteFooter from "@/components/marketing/SiteFooter";
import LifetimePrice from "@/components/LifetimePrice";
import LifetimePurchaseButton from "@/components/marketing/LifetimePurchaseButton";
import { LIFETIME_PRICE_ARS, FREE_CLIENT_LIMIT } from "@/lib/plan";
import { SITE_NAME, SITE_OG_IMAGE, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: `Precios de ${SITE_NAME}: gratis o Lifetime con pago único`,
  description: `Plan gratis para siempre (hasta ${FREE_CLIENT_LIMIT} clientes, invoices sin tope) o Lifetime access con pago único de ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")} sin suscripción. Time tracking y facturación para freelancers.`,
  alternates: { canonical: "/precios" },
  openGraph: {
    title: `Precios de ${SITE_NAME}: gratis o Lifetime con pago único`,
    description: `Plan gratis para siempre o pago único de ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")} sin suscripción. Time tracking y facturación para freelancers.`,
    url: `${SITE_URL}/precios`,
    type: "website",
    images: [SITE_OG_IMAGE],
  },
};

export default function PreciosPage() {
  return (
    <div className="bg-white text-slate-900">
      <SiteHeader />

      <section className="mx-auto max-w-4xl px-4 py-16">
        <h1 className="text-center text-3xl font-bold tracking-tight sm:text-4xl">
          Precios simples: gratis, o un único pago
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-slate-600">
          Sin suscripciones. El plan gratis no vence, y si necesitás más, lo desbloqueás todo una
          sola vez y para siempre.
        </p>

        <div className="mx-auto mt-12 grid max-w-4xl gap-8 sm:grid-cols-2">
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-semibold">Gratis</h2>
            <p className="mt-2 text-4xl font-bold tracking-tight">USD 0</p>
            <p className="text-sm text-slate-500">para siempre, sin tarjeta</p>

            <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-600">
              {[
                `Hasta ${FREE_CLIENT_LIMIT} clientes activos`,
                "Invoices ilimitados, en PDF y con link público",
                "Carga de la semana en un paso o día a día",
                "Tarifa y moneda por cliente (9 monedas)",
                "Reportes de horas y montos + export CSV",
                "Conexión MCP (Claude, Cursor)",
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="text-emerald-600" aria-hidden>
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            <Link
              href="/login"
              className="mt-8 rounded-xl border border-slate-300 px-6 py-3 text-center text-base font-semibold text-slate-700 hover:bg-slate-50"
            >
              Empezá gratis
            </Link>
          </div>

          <div className="relative flex flex-col rounded-2xl border-2 border-brand-500 bg-white p-8 shadow-md">
            <span className="absolute -top-3 right-8 rounded-full bg-brand-600 px-4 py-1 text-xs font-semibold text-white">
              Sin suscripción
            </span>
            <h2 className="text-xl font-semibold">Lifetime access</h2>
            <div className="mt-2">
              <LifetimePrice prominent />
            </div>
            <p className="text-sm text-slate-500">pago único, tuyo de por vida</p>

            <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-600">
              {[
                "Todo lo del plan gratis",
                "Clientes activos ilimitados",
                "Tu logo en los invoices, sin la marca Registruti",
                "Recordatorios de cobro por email a tus clientes",
                "Mejoras de las funciones incluidas",
                "Sin mensualidad, sin renovaciones",
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="text-emerald-600" aria-hidden>
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            <LifetimePurchaseButton />
          </div>
        </div>

        <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-slate-600">
          <span className="font-medium text-brand-600">Pago único, sin suscripción.</span> Toggl
          Track Starter cuesta USD 108 por año, todos los años.
        </p>
      </section>

      <section className="border-t border-slate-100 bg-slate-50">
        <div className="mx-auto max-w-3xl px-4 py-16">
          <h2 className="text-center text-2xl font-bold tracking-tight">
            Preguntas frecuentes sobre precios
          </h2>
          <div className="mt-8 space-y-6">
            {[
              {
                q: "¿Por qué pago único?",
                a: "A diferencia de Toggl Track y otros time trackers, que cobran por mes o por año, Registruti es un pago único. No hay renovaciones, no hay aumentos anuales y no hay tarjetas vencidas. Comprás el acceso y lo usás de por vida, con las mejoras de las funciones incluidas. Lo desbloqueás desde la app cuando lo necesites.",
              },
              {
                q: "¿El plan gratis vence alguna vez?",
                a: "No. El plan gratis no tiene fecha de vencimiento y no requiere tarjeta de crédito. Podés usarlo todo el tiempo que quieras con hasta 3 clientes activos y todos los invoices que necesites.",
              },
              {
                q: "¿Qué pasa si supero el límite del plan gratis?",
                a: "Si archivás clientes viejos para liberar lugar, podés seguir en el plan gratis. Si necesitás más clientes activos, el lifetime access los desbloquea de forma ilimitada. Los invoices no tienen tope en ningún plan.",
              },
              {
                q: "¿Puedo pagar en cuotas?",
                a: "El pago se procesa a través de Lemon Squeezy, que acepta tarjetas de crédito y débito. Las opciones de financiación dependen de tu tarjeta y tu banco.",
              },
              {
                q: "¿Hay descuentos para estudiantes o equipos?",
                a: "Por ahora no. Registruti es una herramienta individual con un precio único para todos. Si trabajás en equipo, cada miembro necesita su propia cuenta.",
              },
              {
                q: "¿Puedo probar el Lifetime antes de pagar?",
                a: "Con el plan gratis probás el tracker, los reportes, los invoices en PDF y la conexión MCP sin tarjeta, con hasta 3 clientes activos. El Lifetime suma clientes ilimitados, recordatorios de cobro por email y tu logo en los invoices, sin la marca Registruti.",
              },
              {
                q: "¿Qué pasa si no me gusta después de pagar?",
                a: "Tenés 30 días para pedir un reembolso completo sin preguntas. Escribinos a hola@registruti.app.",
              },
            ].map((faq) => (
              <details
                key={faq.q}
                className="group rounded-xl border border-slate-200 bg-white px-6 py-4"
              >
                <summary className="cursor-pointer list-none text-base font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-3">
                    {faq.q}
                    <span className="text-slate-400 transition group-open:rotate-45" aria-hidden>
                      +
                    </span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Tu próximo invoice, en 2 minutos
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-slate-600">
          Creá tu cuenta, cargá las horas del mes y mandalo. El cliente se crea en el mismo paso
          y queda guardado para el mes que viene.
        </p>
        <Link
          href="/login"
          className="mt-8 inline-block rounded-xl bg-brand-600 px-8 py-3.5 text-base font-semibold text-white shadow-md hover:bg-brand-700"
        >
          Armá tu primer invoice gratis
        </Link>
      </section>

      <SiteFooter />
    </div>
  );
}
