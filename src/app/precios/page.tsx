import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/marketing/SiteHeader";
import SiteFooter from "@/components/marketing/SiteFooter";
import { LIFETIME_PRICE_ARS, FREE_CLIENT_LIMIT, FREE_INVOICE_LIMIT } from "@/lib/plan";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: `Precios de ${SITE_NAME}: gratis o Lifetime con pago único`,
  description: `Plan gratis para siempre (hasta ${FREE_CLIENT_LIMIT} clientes y ${FREE_INVOICE_LIMIT} facturas) o Lifetime access con pago único de ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")} sin suscripción. Time tracking y facturación para freelancers.`,
  alternates: { canonical: "/precios" },
  openGraph: {
    title: `Precios de ${SITE_NAME}: gratis o Lifetime con pago único`,
    description: `Plan gratis para siempre o pago único de ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")} sin suscripción. Time tracking y facturación para freelancers.`,
    url: `${SITE_URL}/precios`,
    type: "website",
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
                `Hasta ${FREE_CLIENT_LIMIT} clientes activos y ${FREE_INVOICE_LIMIT} invoices`,
                "Carga del mes completo o tracker semanal",
                "Tarifa y moneda por cliente (9 monedas)",
                "Reportes de horas y montos + export CSV",
                "Invoices en PDF con link público",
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

          <div className="relative flex flex-col rounded-2xl border-2 border-indigo-500 bg-white p-8 shadow-md">
            <span className="absolute -top-3 right-8 rounded-full bg-gradient-to-r from-indigo-600 to-indigo-500 px-4 py-1 text-xs font-semibold text-white">
              Sin suscripción
            </span>
            <h2 className="text-xl font-semibold">Lifetime access</h2>
            <p className="mt-2 text-4xl font-bold tracking-tight">
              ARS {LIFETIME_PRICE_ARS.toLocaleString("es-AR")}
            </p>
            <p className="text-sm text-slate-500">pago único, tuyo de por vida</p>

            <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-600">
              {[
                "Todo lo del plan gratis",
                "Clientes activos ilimitados",
                "Invoices ilimitados",
                "Todas las funcionalidades futuras",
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

            <Link
              href="/login"
              className="mt-8 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-6 py-3 text-center text-base font-semibold text-white shadow-sm hover:from-indigo-700 hover:to-indigo-600"
            >
              Crear cuenta y desbloquear
            </Link>
          </div>
        </div>

        <div className="mt-10 space-y-6 text-center text-sm text-slate-600">
          <p>
            El lifetime access se desbloquea desde la app cuando lo necesites. Comparado con Toggl
            Track Starter (USD 108 por año, todos los años), se paga solo.
          </p>
          <p className="text-base font-medium text-slate-900">
            <span className="text-indigo-600">Pago único, sin suscripción:</span> pagás una vez y es
            tuyo para siempre
          </p>
          <p>
            A diferencia de Toggl Track y otros time trackers que cobran por mes o por año, Registruti
            ofrece un pago único. No hay renovaciones, no hay aumentos anuales, no hay tarjetas
            vencidas. Comprás el acceso y lo usás de por vida, con todas las actualizaciones
            incluidas.
          </p>
        </div>
      </section>

      <section className="border-t border-slate-100 bg-slate-50">
        <div className="mx-auto max-w-3xl px-4 py-16">
          <h2 className="text-center text-2xl font-bold tracking-tight">
            Preguntas frecuentes sobre precios
          </h2>
          <div className="mt-8 space-y-6">
            {[
              {
                q: "¿El plan gratis vence alguna vez?",
                a: "No. El plan gratis no tiene fecha de vencimiento y no requiere tarjeta de crédito. Podés usarlo todo el tiempo que quieras con hasta 3 clientes activos y 4 invoices.",
              },
              {
                q: "¿Qué pasa si supero los límites del plan gratis?",
                a: "Si archivás clientes viejos para liberar lugar, podés seguir en el plan gratis. Si necesitás más clientes o invoices activos, el lifetime access los desbloquea de forma ilimitada.",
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
                a: "El plan gratis incluye todas las funcionalidades del Lifetime (tracker, reportes, invoices en PDF, conexión MCP), solo con límites en la cantidad. Probá todo sin tarjeta, y cuando necesites más clientes o invoices, desbloqueás el acceso.",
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
          className="mt-8 inline-block rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-8 py-3.5 text-base font-semibold text-white shadow-md hover:from-indigo-700 hover:to-indigo-600"
        >
          Armá tu primer invoice gratis
        </Link>
      </section>

      <SiteFooter />
    </div>
  );
}
