import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import Wordmark from "@/components/Wordmark";
import InvoiceDocument from "@/components/InvoiceDocument";
import LandingAuthRedirect from "@/components/LandingAuthRedirect";
import LifetimePrice, { LifetimeFaqAnswer } from "@/components/LifetimePrice";
import SiteHeader from "@/components/marketing/SiteHeader";
import SiteFooter from "@/components/marketing/SiteFooter";
import { LIFETIME_PRICE_ARS } from "@/lib/plan";
import {
  SAMPLE_CLIENT,
  SAMPLE_ENTRIES,
  SAMPLE_INVOICE,
  SAMPLE_ISSUER,
} from "@/lib/sampleInvoice";
import {
  SITE_AUTHOR,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  authorPersonJsonLd,
} from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/**
 * Titular del hero. El uso real (Supabase + PostHog, nov 2026) es de
 * facturación puntual: la gente llega con las horas sabidas, las carga juntas
 * y emite el invoice en la misma sesión. Por eso la promesa es el invoice y
 * el registro de horas es el medio.
 *
 * Las dos variantes quedan acá para probarlas de a una (se cambia `HERO`).
 * No hay split en simultáneo a propósito: con ~90 visitas por mes ningún A/B
 * llega a un resultado, así que se compara el signup rate por período.
 */
const HERO_VARIANTS = {
  horas: {
    before: "Pasá tus horas a un invoice para tu cliente de afuera, ",
    accent: "en 2 minutos",
  },
  usd: {
    before: "Tu invoice en USD, listo para mandar. ",
    accent: "En español",
  },
};
const HERO = HERO_VARIANTS.horas;

const FEATURES = [
  {
    icon: "🧾",
    title: "Invoices que se arman solos",
    description:
      "Elegí cliente y período, y el invoice sale de tus horas: numeración automática, tus datos de cobro al pie, estados (borrador, enviado, pagado) y PDF listo para mandar.",
  },
  {
    icon: "🗂️",
    title: "Se acuerda de todo, mes a mes",
    description:
      "Clientes, tarifas, tus datos como emisor y cómo cobrás (Wise, PayPal, alias o CBU) quedan guardados. El mes que viene solo cargás las horas.",
  },
  {
    icon: "🗓️",
    title: "Cargá el mes entero de una vez",
    description:
      "¿Ya sabés cuántas horas hiciste? Completá los días del mes en una sola pantalla, o rellená de lunes a viernes con un clic. Si preferís el día a día, también está el tracker semanal.",
  },
  {
    icon: "💱",
    title: "Cada cliente, su tarifa y su moneda",
    description:
      "Cada cliente con su tarifa por hora y su moneda: USD, EUR, ARS, UYU, BRL, CLP, COP, MXN o GBP. Cobrale en dólares al de afuera y en pesos al local sin hacer cuentas aparte.",
  },
  {
    icon: "🔗",
    title: "Un link y tu cliente ve todo",
    description:
      "Cada invoice tiene un link público con el detalle de horas y montos. Tu cliente lo abre sin crear cuenta: trazabilidad total, cero idas y vueltas por mail.",
  },
  {
    icon: "🇦🇷",
    title: "100% en español, cero curva de aprendizaje",
    description:
      "Hecha para freelancers hispanohablantes, no para equipos enterprise. Sin menús traducidos a medias ni configuración de media hora: entrás, cargás y facturás.",
  },
];

const COMPARISON: { criterio: string; diamble: string; toggl: string; wins: boolean }[] = [
  {
    criterio: "Precio para facturar con tarifas",
    diamble: "Gratis; todo ilimitado con un pago único (sin suscripción)",
    toggl: "USD 9–11/usuario/mes (plan Starter)",
    wins: true,
  },
  { criterio: "Idioma", diamble: "100% en español", toggl: "Solo en inglés", wins: true },
  {
    criterio: "Facturación incluida",
    diamble: "Sí: generada desde tus horas, con PDF y estados",
    toggl: "Tarifas en planes pagos; facturación limitada",
    wins: true,
  },
  {
    criterio: "Link público para tu cliente",
    diamble: "Sí: detalle de horas y montos sin crear cuenta",
    toggl: "No tiene equivalente directo",
    wins: true,
  },
  {
    criterio: "Multi-moneda con foco LatAm",
    diamble: "9 monedas, incluidas ARS, UYU, CLP, COP, MXN y BRL",
    toggl: "Multi-moneda en planes pagos",
    wins: true,
  },
  {
    criterio: "Pensada para",
    diamble: "Freelancers y consultores independientes",
    toggl: "Equipos y empresas",
    wins: true,
  },
  {
    criterio: "Asistentes de IA (MCP)",
    diamble: "Sí: servidor MCP integrado — conectalo a Claude o Cursor con un clic",
    toggl: "Sin soporte oficial",
    wins: true,
  },
  {
    criterio: "Apps móviles",
    diamble: "No (web, usable desde el celular)",
    toggl: "Sí, iOS y Android",
    wins: false,
  },
  {
    criterio: "Timer automático en tiempo real",
    diamble: "No: cargás bloques de 15 min a 8 hs",
    toggl: "Sí, con cronómetro y detección de actividad",
    wins: false,
  },
];

const STEPS = [
  {
    title: "Cargá las horas del mes",
    description:
      "Todas juntas en una pantalla o día a día, como prefieras. El cliente se crea en el mismo paso, con su tarifa y su moneda.",
  },
  {
    title: "Elegí el cliente y el período",
    description:
      "Registruti suma las horas, aplica la tarifa y arma el invoice con numeración automática, tus datos y cómo querés cobrar.",
  },
  {
    title: "Mandá el invoice",
    description:
      "Bajalo en PDF o compartile a tu cliente el link público con el detalle. El mes que viene ya está todo cargado: solo cambian las horas.",
  },
];

// `link` es opcional y solo para la UI: el JSON-LD FAQPage usa `a`, que tiene
// que ser texto plano.
const FAQS: { q: string; a: string; link?: { href: string; label: string } }[] = [
  {
    q: "¿Hay una alternativa gratis a Toggl Track?",
    a: "Sí. Registruti es una alternativa gratuita y en español a Toggl Track, pensada para freelancers. Incluye desde el inicio lo que en Toggl requiere el plan Starter (USD 9/usuario/mes con facturación anual): tarifas por cliente, montos facturables y generación de facturas. Empezá gratis hoy, sin tarjeta.",
  },
  {
    q: "¿Cuánto cuesta Registruti?",
    a: `El plan gratis no vence nunca e incluye todas las funcionalidades —tracker, reportes, invoices en PDF con link público y conexión MCP— con un tope de 3 clientes activos y 4 invoices. Si necesitás más, el lifetime access desbloquea clientes e invoices ilimitados con un único pago de ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")} de por vida: no hay suscripción mensual ni anual.`,
  },
  {
    q: "¿Cómo llevo el control de horas como freelancer?",
    a: "La clave es registrar las horas el mismo día, asociadas a un cliente y con una descripción corta de la tarea. En Registruti lo hacés en una vista semanal con bloques de 15 minutos a 8 horas, y los reportes te muestran automáticamente cuántas horas y cuánta plata acumulaste por cliente en la semana, el mes o el rango que elijas.",
    link: {
      href: "/blog/control-de-horas-trabajadas",
      label: "Guía de control de horas trabajadas, con planilla gratis",
    },
  },
  {
    q: "¿Cuánto debería cobrar por hora como freelance?",
    a: "No sale de mirar lo que cobra el mercado: sale del ingreso que querés llevarte, más tus gastos e impuestos, dividido por las horas que realmente podés facturar, que son menos de las que pensás. Registruti tiene una calculadora gratis y sin registro que hace esa cuenta en 9 monedas, con rangos por especialidad y por país. Si después creás tu cuenta, tu primer cliente arranca con esa tarifa cargada.",
    link: { href: "/cuanto-cobrar-por-hora", label: "Calcular cuánto cobrar por hora" },
  },
  {
    q: "¿Puedo facturar en pesos y en dólares a la vez?",
    a: "Sí. Cada cliente tiene su propia tarifa y su propia moneda: podés cobrarle en ARS a un cliente local y en USD a uno del exterior, sin conversiones manuales. Hay 9 monedas disponibles: ARS, USD, EUR, UYU, BRL, CLP, COP, MXN y GBP.",
  },
  {
    q: "¿Mi cliente puede ver las horas que le facturo?",
    a: "Sí, y sin crear cuenta. Cada factura genera un link público con el detalle completo de horas, descripciones y montos. Se lo mandás y tu cliente verifica todo por su cuenta: menos discusiones, más confianza, trazabilidad total.",
  },
  {
    q: "¿Cómo genero la factura desde mis horas trackeadas?",
    a: "Elegís el cliente y el período, y Registruti arma el invoice automáticamente con todas las horas registradas, la tarifa del cliente y la numeración correlativa. Después lo gestionás por estados (borrador, enviado, pagado) y lo exportás a PDF para imprimir o enviar.",
    link: { href: "/invoice-de-ejemplo", label: "Ver un invoice de ejemplo" },
  },
  {
    q: "¿El invoice de Registruti es una factura con validez fiscal?",
    a: "No, y por eso en la app lo llamamos invoice y no factura. Es un documento comercial: el detalle de horas, la tarifa y el monto a cobrar, con tus datos de pago, para que tu cliente lo revise y apruebe. No reemplaza la factura electrónica de ARCA (ex AFIP), DGI, SII, SAT o el organismo de tu país, que la seguís emitiendo como siempre. Lo habitual es usar los dos: el invoice para justificar el monto, la factura fiscal para cobrarlo.",
    link: { href: "/invoice-de-ejemplo", label: "Ver cómo queda" },
  },
  {
    q: "¿Puedo cargar horas hablándole a Claude u otro asistente de IA?",
    a: "Sí. Registruti tiene un servidor MCP (Model Context Protocol) integrado: lo agregás como conector en Claude (web, escritorio o celular), Claude Code, Cursor u otro cliente MCP, autorizás el acceso con tu cuenta y le pedís cosas como “cargá 2 horas de hoy para Acme” o “¿cuántas horas facturables llevo este mes?”. No hay que instalar nada. En el blog hay un tutorial paso a paso.",
  },
  {
    q: "¿Registruti sirve para equipos o empresas?",
    a: "No es el foco. Registruti está diseñada para freelancers y consultores independientes que facturan por hora a varios clientes. Si necesitás gestión de equipos, permisos y nómina, una herramienta enterprise te va a servir mejor; si trabajás por tu cuenta, acá no pagás por funciones que no usás.",
  },
];

// Quién es quién: la Organization tiene a Nico como fundador y la
// SoftwareApplication lo tiene como creador, los dos apuntando al mismo nodo
// Person (con el @id que comparten los tres sitios). Así Google y las IAs
// conectan Registruti con la persona, y a la persona con sus otros productos.
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    authorPersonJsonLd(),
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png` },
      sameAs: [SITE_AUTHOR.x, SITE_AUTHOR.linkedin],
      founder: { "@id": SITE_AUTHOR.id },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      inLanguage: "es",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Time tracking y facturación",
      operatingSystem: "Web",
      inLanguage: "es",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: [
        "Registro de horas semanal en bloques de 15 minutos",
        "Tarifa por hora y moneda propia por cliente (9 monedas)",
        "Reportes de horas y montos facturables por cliente y período",
        "Generación de facturas en PDF desde las horas trackeadas",
        "Link público por factura para compartir con el cliente",
        "Servidor MCP para cargar horas por lenguaje natural",
      ],
      audience: { "@type": "Audience", audienceType: "Freelancers y consultores independientes" },
      author: { "@id": `${SITE_URL}/#organization` },
      creator: { "@id": SITE_AUTHOR.id },
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQS.map((faq) => ({
        "@type": "Question",
        name: faq.q,
        acceptedAnswer: { "@type": "Answer", text: faq.a },
      })),
    },
  ],
};

export default function LandingPage() {
  return (
    <div className="bg-white text-slate-900">
      <LandingAuthRedirect />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />

      <SiteHeader />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-gradient-to-b from-indigo-50 via-indigo-50/40 to-transparent"
          aria-hidden
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-16 lg:grid-cols-2">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
              <span aria-hidden>🧾</span> Para freelancers de Latinoamérica con clientes afuera
            </p>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              {HERO.before}
              <span className="bg-gradient-to-r from-indigo-600 to-indigo-500 bg-clip-text text-transparent">
                {HERO.accent}
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600">
              Registruti recuerda tus clientes, tarifas y cómo cobrás. Cada mes solo cargás las
              horas, elegís el cliente y mandás el invoice en USD (o en la moneda que factures),
              en PDF o con un link. Gratis para empezar.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/login"
                className="rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-6 py-3 text-base font-semibold text-white shadow-md hover:from-indigo-700 hover:to-indigo-600"
              >
                Armá tu primer invoice gratis
              </Link>
              <Link
                href="/invoice-de-ejemplo"
                className="rounded-xl border border-slate-300 px-6 py-3 text-base font-medium text-slate-700 hover:bg-slate-50"
              >
                Ver un invoice de ejemplo
              </Link>
            </div>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600">
              El invoice es un documento comercial para tu cliente: el detalle de horas, la tarifa y
              el monto. No es una factura fiscal. La electrónica de ARCA, DGI, SII o SAT la seguís
              emitiendo vos.
            </p>
            <p className="mt-2 text-sm text-slate-500">Sin tarjeta de crédito. Sin instalación.</p>
          </div>

          {/* Mock del producto */}
          {/* El mock (un invoice, que es la promesa) es decorativo, pero el
              link al invoice de ejemplo de abajo es real: el aria-hidden va
              por partes, para no esconder un elemento enfocable. */}
          <div className="relative">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
              <div aria-hidden>
                <div className="mb-4 flex items-start justify-between">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Invoice
                    </p>
                    <p className="text-sm font-semibold">INV-0007</p>
                  </div>
                  <div className="text-right text-[10px] text-slate-500">
                    <p className="font-medium text-slate-700">Estudio Galley</p>
                    <p>01/10/2026 – 31/10/2026</p>
                  </div>
                </div>
                <div className="space-y-2">
                  {[
                    ["Auditoría de producto", "18:30"],
                    ["Discovery + roadmap Q4", "14:00"],
                    ["Sesiones de mentoría", "10:00"],
                  ].map(([task, duration]) => (
                    <div
                      key={task}
                      className="flex items-center justify-between gap-2.5 rounded-lg border border-slate-100 px-3 py-2"
                    >
                      <p className="truncate text-xs font-medium">{task}</p>
                      <span className="font-mono text-xs text-slate-600">{duration}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-end justify-between border-t border-slate-100 pt-3">
                  <div className="text-[10px] text-slate-500">
                    <p>42:30 h × USD 40/h</p>
                    <p className="mt-1">Cobro: Wise · PayPal · alias/CBU</p>
                  </div>
                  <p className="text-lg font-bold tracking-tight">USD 1.700,00</p>
                </div>
              </div>
              {/* Se puede ver entero (y bajar el PDF) antes de registrarse. */}
              <Link
                href="/invoice-de-ejemplo"
                className="mt-4 flex items-center justify-between rounded-lg bg-gradient-to-r from-indigo-50 to-violet-50 px-3 py-2.5 transition hover:from-indigo-100 hover:to-violet-100"
              >
                <span className="text-xs font-medium text-indigo-800">
                  Así lo ve tu cliente
                </span>
                <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700 shadow-sm">
                  Ver ejemplo →
                </span>
              </Link>
            </div>
            <div
              className="absolute -bottom-6 -right-6 -z-10 h-40 w-40 rounded-full bg-gradient-to-br from-indigo-300/40 to-violet-400/40 blur-2xl"
              aria-hidden
            />
          </div>
        </div>
      </section>

      {/* El mock del hero es decorativo. Acá está el documento real, el mismo
          que abre el cliente con el link público, para verlo antes de crear cuenta. */}
      <section className="border-t border-slate-100 bg-slate-50">
        <div className="mx-auto max-w-3xl px-4 py-16">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Así le llega a tu cliente</h2>
          <p className="mt-3 text-slate-600">
            Cada invoice tiene un link público. Tu cliente lo abre sin crear cuenta: ve las horas,
            la tarifa, el total y cómo pagarte, y puede bajar el PDF. Es el mismo documento que el{" "}
            <Link
              href="/invoice-de-ejemplo"
              className="font-medium text-indigo-600 underline-offset-2 hover:underline"
            >
              invoice de ejemplo
            </Link>
            .
          </p>
          <div className="mt-8">
            <p className="mb-3">
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                Ejemplo
              </span>
            </p>
            <InvoiceDocument
              invoice={SAMPLE_INVOICE}
              clientName={SAMPLE_CLIENT.name}
              clientContact={SAMPLE_CLIENT.contact_name}
              clientEmail={SAMPLE_CLIENT.email}
              entries={SAMPLE_ENTRIES}
              issuer={SAMPLE_ISSUER}
            />
          </div>
        </div>
      </section>

      {/* Propuesta de valor */}
      <section className="border-y border-slate-100 bg-slate-50">
        <div className="mx-auto max-w-4xl px-4 py-16 text-center">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            De las horas del mes al invoice enviado, sin planillas ni plantillas.
          </h2>
          <p className="mx-auto mt-4 max-w-3xl text-slate-600">
            Los generadores de facturas gratis empiezan de cero cada vez. Registruti guarda tus
            clientes, sus tarifas y tus datos de cobro: cargás las horas del mes, cada cliente con
            su moneda, y el invoice sale con el detalle completo. Tu cliente lo ve desde un link
            público, sin crear cuenta ni pedirte explicaciones. En español y sin las funciones
            enterprise que nunca vas a usar.
          </p>
        </div>
      </section>

      {/* Features */}
      <section id="funcionalidades" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20">
        <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
          Todo lo que necesitás para cobrar tus horas
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">
          Ni más, ni menos: lo que un freelancer usa cada vez que factura.
        </p>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
            >
              <span className="text-3xl" aria-hidden>
                {feature.icon}
              </span>
              <h3 className="mt-3 text-base font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Cómo funciona */}
      <section id="como-funciona" className="scroll-mt-20 border-y border-slate-100 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
            Cómo funciona
          </h2>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <div key={step.title} className="relative">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-indigo-500 text-base font-bold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Conexión MCP */}
      <section className="mx-auto max-w-6xl px-4 pt-16">
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-violet-50 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="text-3xl" aria-hidden>
              🤖
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Cargá horas hablándole a Claude
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
                Registruti tiene servidor MCP integrado: conectala con un clic a Claude (web,
                escritorio o celular), Claude Code o Cursor y pedile “cargá 2 horas de hoy para
                Acme” o “¿cuánto facturo este mes?” sin abrir la app.
              </p>
            </div>
          </div>
          <Link
            href="/blog/mcp"
            className="shrink-0 rounded-lg border border-indigo-200 bg-white px-4 py-2 text-sm font-medium text-indigo-700 shadow-sm hover:bg-indigo-50"
          >
            Ver el tutorial →
          </Link>
        </div>
      </section>

      {/* Las dos calculadoras: la de tarifa es la página con más impresiones
          orgánicas del sitio, y la de horas trabajadas apunta a la búsqueda
          con más volumen de todo el blog. Desde acá les pasamos autoridad
          interna y le damos al visitante nuevo el paso previo a cargar su
          primer cliente (la tarifa calculada viaja al onboarding). */}
      <section className="mx-auto max-w-6xl px-4 pt-6">
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <span className="text-3xl" aria-hidden>
              🧮
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Dos calculadoras gratis: cuánto cobrar por hora y cuántas horas trabajaste
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
                Calculá tu tarifa freelance con la fórmula real (ingreso deseado, gastos,
                impuestos y horas facturables, en 9 monedas) y sumá las horas de la semana con
                entrada, salida y descansos. Sin registro. Cuando creás tu cuenta, el primer
                cliente ya arranca con la tarifa cargada.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              href="/cuanto-cobrar-por-hora"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-100"
            >
              Calcular mi tarifa →
            </Link>
            <Link
              href="/calculadora-de-horas-trabajadas"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-100"
            >
              Calcular horas trabajadas →
            </Link>
          </div>
        </div>
      </section>

      {/* Precios */}
      <section id="precios" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20">
        <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
          Precios simples: gratis, o un único pago
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600">
          Sin suscripciones. El plan gratis no vence, y si necesitás más, lo desbloqueás todo una
          sola vez y para siempre.
        </p>
        <div className="mx-auto mt-10 grid max-w-3xl gap-6 sm:grid-cols-2">
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-semibold">Gratis</h3>
            <p className="mt-1 text-3xl font-bold tracking-tight">USD 0</p>
            <p className="text-sm text-slate-500">para siempre, sin tarjeta</p>
            <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-600">
              {[
                "Hasta 3 clientes activos y 4 invoices",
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
              className="mt-6 rounded-xl border border-slate-300 px-5 py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Empezá gratis
            </Link>
          </div>
          <div className="relative flex flex-col rounded-2xl border-2 border-indigo-500 bg-white p-6 shadow-md">
            <span className="absolute -top-3 right-6 rounded-full bg-gradient-to-r from-indigo-600 to-indigo-500 px-3 py-0.5 text-xs font-semibold text-white">
              Sin suscripción
            </span>
            <h3 className="text-lg font-semibold">Lifetime access</h3>
            <div className="mt-2">
              <LifetimePrice />
            </div>
            <p className="text-sm text-slate-500">pago único, tuyo de por vida</p>
            <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-600">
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
              className="mt-6 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-5 py-2.5 text-center text-sm font-semibold text-white shadow-sm hover:from-indigo-700 hover:to-indigo-600"
            >
              Crear cuenta y desbloquear
            </Link>
          </div>
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-slate-500">
          El lifetime access se desbloquea desde la app cuando lo necesites. Comparado con Toggl
          Track Starter (USD 108 por año, todos los años), se paga solo.
        </p>
      </section>

      {/* vs Toggl Track */}
      <section id="vs-toggl" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20">
        <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
          Registruti vs. Toggl Track
        </h2>
        <p className="mx-auto mt-3 max-w-3xl text-center text-slate-600">
          Toggl Track es una gran herramienta, pero está pensada (y cobrada) para equipos. Si sos
          freelancer y lo que necesitás es trackear, reportar y facturar, esta es la comparación
          honesta:
        </p>
        <div className="mt-10 overflow-x-auto rounded-2xl border border-slate-200 shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-5 py-4">Criterio</th>
                <th className="px-5 py-4">
                  <span className="flex items-center gap-1.5 text-indigo-600">
                    <Logo size={16} /> <Wordmark className="text-sm" />
                  </span>
                </th>
                <th className="px-5 py-4">Toggl Track</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {COMPARISON.map((row) => (
                <tr key={row.criterio}>
                  <td className="px-5 py-4 font-medium">{row.criterio}</td>
                  <td className={`px-5 py-4 ${row.wins ? "font-medium text-emerald-700" : "text-slate-500"}`}>
                    {row.criterio === "Precio para facturar con tarifas" ? (
                      <LifetimePrice variant="compact" lead="Gratis, o un pago único de" />
                    ) : (
                      row.diamble
                    )}
                  </td>
                  <td className="px-5 py-4 text-slate-500">{row.toggl}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mx-auto mt-6 max-w-3xl text-center text-sm italic text-slate-500">
          Resumen honesto: si necesitás cronómetro corriendo en segundo plano y app nativa, Toggl
          gana. Si necesitás pasar de horas a factura cobrable, en tu idioma y sin pagar USD 120 al
          año, Registruti es para vos.
        </p>
        <p className="mt-4 text-center">
          <Link
            href="/alternativa-toggl-track"
            className="text-sm font-medium text-indigo-600 underline-offset-2 hover:underline"
          >
            Ver la comparación completa: Registruti como alternativa a Toggl Track →
          </Link>
        </p>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 border-y border-slate-100 bg-slate-50">
        <div className="mx-auto max-w-3xl px-4 py-20">
          <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
            Preguntas frecuentes
          </h2>
          <div className="mt-10 space-y-3">
            {FAQS.map((faq) => (
              <details
                key={faq.q}
                className="group rounded-xl border border-slate-200 bg-white px-5 py-4"
              >
                <summary className="cursor-pointer list-none text-sm font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-3">
                    {faq.q}
                    <span className="text-slate-400 transition group-open:rotate-45" aria-hidden>
                      +
                    </span>
                  </span>
                </summary>
                {faq.q === "¿Cuánto cuesta Registruti?" ? (
                  <LifetimeFaqAnswer text={faq.a} />
                ) : (
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{faq.a}</p>
                )}
                {faq.link ? (
                  <p className="mt-2 text-sm">
                    <Link
                      href={faq.link.href}
                      className="font-medium text-indigo-600 underline-offset-2 hover:underline"
                    >
                      {faq.link.label} →
                    </Link>
                  </p>
                ) : null}
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section className="mx-auto max-w-4xl px-4 py-20 text-center">
        <Logo size={48} />
        <h2 className="mt-5 text-2xl font-bold tracking-tight sm:text-3xl">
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
