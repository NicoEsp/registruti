import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Logo from "@/components/Logo";
import Wordmark from "@/components/Wordmark";
import InvoiceDocument from "@/components/InvoiceDocument";
import LandingAuthRedirect from "@/components/LandingAuthRedirect";
import LifetimePrice, { LifetimeFaqAnswer } from "@/components/LifetimePrice";
import SiteHeader from "@/components/marketing/SiteHeader";
import SiteFooter from "@/components/marketing/SiteFooter";
import { FREE_CLIENT_LIMIT, LIFETIME_PRICE_ARS } from "@/lib/plan";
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
// Capturas reales de la app (cuenta de prueba con los mismos datos del invoice
// de ejemplo: Mariana y Estudio Galley, septiembre de 2026).
import capturaInvoices from "../../public/capturas/invoices.png";
import capturaCargarSemana from "../../public/capturas/cargar-semana.png";
import capturaNuevoInvoice from "../../public/capturas/nuevo-invoice.png";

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

// Sin íconos: el título de cada fila alcanza.
const FEATURES = [
  {
    title: "Invoices que se arman solos",
    description:
      "Elegí cliente y período, y el invoice sale de tus horas: numeración automática, tus datos de cobro al pie, estados (borrador, enviado, pagado) y PDF listo para mandar.",
  },
  {
    title: "Se acuerda de todo, mes a mes",
    description:
      "Clientes, tarifas, tus datos como emisor y cómo cobrás (Wise, PayPal, alias o CBU) quedan guardados. El mes que viene solo cargás las horas.",
  },
  {
    title: "Cargá la semana de una vez",
    description:
      "¿Ya sabés cuántas horas hiciste, o las que vas a trabajar? Completá los días de la semana en una sola pantalla, o rellená de lunes a viernes con un clic. Si preferís el día a día, también está el tracker.",
  },
  {
    title: "Cada cliente, su tarifa y su moneda",
    description:
      "Cada cliente con su tarifa por hora y su moneda: USD, EUR, ARS, UYU, BRL, CLP, COP, MXN o GBP. Cobrale en dólares al de afuera y en pesos al local sin hacer cuentas aparte.",
  },
  {
    title: "Un link y tu cliente ve todo",
    description:
      "Cada invoice tiene un link público con el detalle de horas y montos. Tu cliente lo abre sin crear cuenta y revisa cada día trabajado sin pedirte el detalle por mail.",
  },
  {
    title: "En español y para una sola persona",
    description:
      "Hecha para freelancers hispanohablantes, no para equipos enterprise: no hay roles, permisos ni proyectos que configurar antes de cargar la primera hora.",
  },
];

const COMPARISON: { criterio: string; diamble: string; toggl: string; wins: boolean }[] = [
  {
    criterio: "Precio para facturar con tarifas",
    diamble: "Gratis hasta 3 clientes; ilimitado con un pago único (sin suscripción)",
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

// `link` es opcional y solo para la UI: el JSON-LD FAQPage usa `a`, que tiene
// que ser texto plano.
const FAQS: { q: string; a: string; link?: { href: string; label: string } }[] = [
  {
    q: "¿Hay una alternativa gratis a Toggl Track?",
    a: "Sí. Registruti es una alternativa gratuita y en español a Toggl Track, pensada para freelancers. Incluye desde el inicio lo que en Toggl requiere el plan Starter (USD 9/usuario/mes con facturación anual): tarifas por cliente, montos facturables y generación de facturas. Empezá gratis hoy, sin tarjeta.",
  },
  {
    q: "¿Cuánto cuesta Registruti?",
    a: `El plan gratis no vence nunca e incluye tracker, reportes, invoices ilimitados en PDF con link público y conexión MCP, con un tope de 3 clientes activos. El lifetime access desbloquea clientes ilimitados, recordatorios de cobro por email e invoices con tu logo y sin la marca Registruti, con un único pago de ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")} de por vida: no hay suscripción mensual ni anual.`,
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
    a: "Sí, y sin crear cuenta. Cada factura genera un link público con el detalle completo de horas, descripciones y montos. Se lo mandás y tu cliente revisa cada entrada por su cuenta, sin pedirte el detalle por mail.",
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
    a: "Sí. Registruti tiene un servidor MCP (Model Context Protocol) integrado: lo agregás como conector en Claude (web, escritorio o celular), Claude Code, Cursor u otro cliente MCP, autorizás el acceso con tu cuenta y le pedís cosas como “cargá 2 horas de hoy para Acme”, “¿cuántas horas facturables llevo este mes?” o “armá el invoice de Acme”. No hay que instalar nada. En el blog hay un tutorial paso a paso.",
  },
  {
    q: "¿Registruti sirve para equipos o empresas?",
    a: "Registruti está diseñada para freelancers y consultores independientes que facturan por hora a varios clientes. Si necesitás gestión de equipos, permisos y nómina, una herramienta enterprise te va a servir mejor; si trabajás por tu cuenta, acá no pagás por esas funciones.",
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

// Sombra de "papel apoyado" para las capturas: una sola, siempre la misma, en
// vez de shadow-sm/md/xl según la caja.
const PAPER_SHADOW = "shadow-[0_1px_2px_rgba(15,23,42,0.06),0_18px_40px_-20px_rgba(15,23,42,0.28)]";

const PRIMARY_CTA =
  "inline-block rounded-control bg-brand-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-brand-700";

const TEXT_LINK =
  "font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 transition-colors hover:decoration-brand-700";

export default function LandingPage() {
  return (
    <div className="bg-white text-slate-900">
      <LandingAuthRedirect />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />

      <SiteHeader />

      {/* Hero: título a la izquierda, bajada y acciones en la otra columna,
          abajo alineado; y la app de verdad apenas se scrollea. */}
      <section className="border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:pt-20">
          <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
            <h1 className="text-[2.35rem] font-semibold leading-[1.08] text-slate-900 sm:text-5xl lg:col-span-7 lg:text-[3.25rem]">
              {HERO.before}
              {HERO.accent}
            </h1>
            <div className="lg:col-span-5 lg:self-end">
              <p className="text-lg leading-relaxed text-slate-600">
                Registruti recuerda tus clientes, tarifas y cómo cobrás. Cada mes solo cargás las
                horas, elegís el cliente y mandás el invoice en USD (o en la moneda que factures),
                en PDF o con un link. Gratis para empezar.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link href="/login" className={PRIMARY_CTA}>
                  Armá tu primer invoice gratis
                </Link>
                <Link href="/invoice-de-ejemplo" className={TEXT_LINK}>
                  Ver un invoice de ejemplo
                </Link>
              </div>
            </div>
          </div>

          <figure className="mt-14">
            {/* En mobile la captura de escritorio achicada no se lee: va a
                900px, arranca en el título de la pantalla (el menú lateral
                queda afuera) y se desliza de costado. */}
            <div className="-mx-4 overflow-x-auto px-4 pb-6 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0">
              <Image
                src={capturaInvoices}
                alt="Pantalla de Invoices de Registruti: el invoice INV-0007 de Estudio Galley por 18:45 horas y USD 750 figura como enviado, los anteriores como pagados, y un aviso ofrece armar el invoice de las horas de Northwind Labs que faltan facturar."
                priority
                sizes="(min-width: 1152px) 1120px, (min-width: 640px) 100vw, 900px"
                className={`-ml-[220px] h-auto w-[900px] max-w-none rounded-paper border border-slate-200 sm:ml-0 sm:w-full sm:max-w-full ${PAPER_SHADOW}`}
              />
            </div>
            <figcaption className="mt-3 text-sm text-slate-500">
              Invoices el 5 de octubre, en una cuenta de prueba: septiembre facturado, lo cobrado
              marcado como pagado y las horas de octubre que todavía no se facturaron.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Una sola frase, sin nada alrededor. */}
      <section className="bg-brand-950 text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
          <h2 className="max-w-4xl text-[1.75rem] font-medium leading-snug sm:text-[2.5rem] sm:leading-[1.2]">
            Un generador de facturas empieza de cero cada mes. Registruti ya tiene tus clientes,
            sus tarifas y tus datos de cobro: el mes que viene solo cambian las horas.
          </h2>
        </div>
      </section>

      {/* El proceso contado con la app, sobre un caso de ejemplo de punta a
          punta: las capturas, el invoice de abajo y el de /invoice-de-ejemplo
          son el mismo INV-0007. */}
      <section id="como-funciona" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:py-24">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">
              El cierre de septiembre de Mariana, pantalla por pantalla
            </h2>
            <p className="mt-4 leading-relaxed text-slate-600">
              Mariana es diseñadora UX en Córdoba y le factura en dólares a Estudio Galley. Es la
              cuenta de prueba con la que sacamos estas capturas de la app.
            </p>
          </div>

          <div className="mt-16 grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-sm font-semibold text-brand-700">Cada viernes de septiembre</p>
              <h3 className="mt-2 text-2xl font-semibold leading-snug">
                Carga la semana en una sola pantalla
              </h3>
              <p className="mt-3 leading-relaxed text-slate-600">
                Elige el cliente y completa los días que trabajó para el estudio esa semana.
                Escribe 3, 3.5, 2:30 o 225m, como le salga; los días vacíos no se cargan. Si alguno
                ya tenía horas, Registruti lo marca antes de duplicarlas.
              </p>
            </div>
            <figure className="lg:col-span-6 lg:col-start-7">
              {/* Recortada a la misma altura que la captura de Nuevo invoice
                  (448 x 544), con fade abajo. Va un poco más angosta para que
                  entren los dos días cargados antes del fade. */}
              <div
                className={`relative aspect-[400/544] w-full max-w-[400px] overflow-hidden rounded-paper border border-slate-200 ${PAPER_SHADOW}`}
              >
                <Image
                  src={capturaCargarSemana}
                  alt="Ventana Cargar la semana: cliente Estudio Galley, semana del 7 al 13 de septiembre, descripción Diseño visual, 2:30 horas el miércoles 9 y 3:30 el viernes 11."
                  sizes="(min-width: 448px) 400px, 90vw"
                  className="h-auto w-full"
                />
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white to-transparent"
                  aria-hidden
                />
              </div>
            </figure>
          </div>

          <div className="mt-20 grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5 lg:col-start-8">
              <p className="text-sm font-semibold text-brand-700">1 de octubre</p>
              <h3 className="mt-2 text-2xl font-semibold leading-snug">
                Arma el invoice con el período ya filtrado
              </h3>
              <p className="mt-3 leading-relaxed text-slate-600">
                Registruti encuentra las 6 entradas sin facturar de septiembre, suma 18:45 horas y
                aplica la tarifa del cliente, USD 40 por hora: USD 750. Ella le pone vencimiento el
                15 de octubre y lo crea con el número que sigue, INV-0007.
              </p>
            </div>
            <figure className="lg:col-span-6 lg:col-start-1 lg:row-start-1">
              <Image
                src={capturaNuevoInvoice}
                alt="Ventana Nuevo invoice: Estudio Galley, del 1 al 30 de septiembre de 2026, vencimiento 15 de octubre, 6 entradas a facturar, 18:45 horas a USD 40 la hora, total USD 750."
                sizes="(min-width: 512px) 448px, 90vw"
                className={`h-auto w-full max-w-[448px] lg:ml-auto rounded-paper border border-slate-200 ${PAPER_SHADOW}`}
              />
            </figure>
          </div>

          <div className="mt-20 grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
            <div className="lg:col-span-4">
              <p className="text-sm font-semibold text-brand-700">El mismo día</p>
              <h3 className="mt-2 text-2xl font-semibold leading-snug">
                Le manda el link a Laura, del estudio
              </h3>
              <p className="mt-3 leading-relaxed text-slate-600">
                Laura lo abre sin crear cuenta: ve cada día trabajado, la tarifa, el total y cómo
                pagarle, y puede bajar el PDF. Es este documento, el mismo que el{" "}
                <Link href="/invoice-de-ejemplo" className={TEXT_LINK}>
                  invoice de ejemplo
                </Link>
                .
              </p>
            </div>
            {/* En desktop, misma altura que las dos capturas de arriba, con fade:
                el documento entero está en /invoice-de-ejemplo. */}
            <div className="relative lg:col-span-8 lg:h-[544px] lg:overflow-hidden lg:rounded-paper lg:border-b lg:border-slate-200">
              <InvoiceDocument
                invoice={SAMPLE_INVOICE}
                clientName={SAMPLE_CLIENT.name}
                clientContact={SAMPLE_CLIENT.contact_name}
                clientEmail={SAMPLE_CLIENT.email}
                entries={SAMPLE_ENTRIES}
                issuer={SAMPLE_ISSUER}
              />
              <div
                className="pointer-events-none absolute inset-x-px bottom-0 hidden h-28 bg-gradient-to-t from-white to-transparent lg:block"
                aria-hidden
              />
            </div>
          </div>
        </div>
      </section>

      {/* Funcionalidades como lista, no como grilla de tarjetas. La conexión
          MCP va primera y destacada: es el diferencial del producto. */}
      <section id="funcionalidades" className="scroll-mt-20 border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">
            Qué hace Registruti, además de sumar horas
          </h2>

          <div className="mt-10 grid gap-8 border-t-4 border-brand-600 bg-white px-6 py-8 sm:px-8 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-5">
              <p className="text-sm font-semibold text-brand-700">Conexión MCP</p>
              <h3 className="mt-2 text-2xl font-semibold leading-snug">
                Cargá horas hablándole a Claude
              </h3>
              <p className="mt-3 leading-relaxed text-slate-600">
                Registruti tiene servidor MCP integrado: la conectás con un clic a Claude (web,
                escritorio o celular), Claude Code o Cursor, y cargás tus horas o armás un invoice
                desde la conversación, sin abrir la app. No hay que instalar nada ni copiar tokens.
              </p>
              <p className="mt-5">
                <Link href="/blog/mcp" className={TEXT_LINK}>
                  Ver el tutorial →
                </Link>
              </p>
            </div>
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Lo que le podés pedir
              </p>
              <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200 font-mono text-sm text-slate-800">
                {[
                  "Cargá 2 horas de hoy para Acme: reunión de kickoff",
                  "Corregí la entrada de ayer de Acme: fueron 1:30",
                  "¿Cuántas horas facturables llevo este mes?",
                  "¿Qué me falta facturar de Estudio Galley?",
                  "Armá el invoice de diciembre para Acme",
                  "¿Qué invoices tengo enviados sin cobrar?",
                ].map((prompt) => (
                  <li key={prompt} className="py-3">
                    “{prompt}”
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <dl className="mt-10 border-b border-slate-200">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="grid gap-2 border-t border-slate-200 py-6 md:grid-cols-12 md:gap-10"
              >
                <dt className="font-display text-xl font-semibold text-slate-900 md:col-span-4">
                  {feature.title}
                </dt>
                <dd className="leading-relaxed text-slate-600 md:col-span-7">
                  {feature.description}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Calculadoras: son la página con más impresiones orgánicas del sitio y
          la búsqueda con más volumen del blog. Desde acá les pasamos autoridad
          interna y le damos al visitante nuevo el paso previo a cargar su
          primer cliente (la tarifa calculada viaja al onboarding). */}
      <section className="border-t border-slate-200">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-20 lg:grid-cols-12 lg:gap-10">
          <h2 className="text-2xl font-semibold leading-snug lg:col-span-5">
            Dos calculadoras gratis: cuánto cobrar por hora y cuántas horas trabajaste
          </h2>
          <div className="lg:col-span-7">
            <p className="leading-relaxed text-slate-600">
              Calculá tu tarifa freelance con la fórmula real (ingreso deseado, gastos, impuestos y
              horas facturables, en 9 monedas) y sumá las horas de la semana con entrada, salida y
              descansos. Sin registro. Cuando creás tu cuenta, el primer cliente ya arranca con la
              tarifa cargada.
            </p>
            <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/cuanto-cobrar-por-hora" className={TEXT_LINK}>
                Calcular mi tarifa →
              </Link>
              <Link href="/calculadora-de-horas-trabajadas" className={TEXT_LINK}>
                Calcular horas trabajadas →
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* Precios */}
      <section id="precios" className="scroll-mt-20 border-t border-slate-200">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">
              Gratis hasta {FREE_CLIENT_LIMIT} clientes, o ilimitado con un solo pago
            </h2>
            <p className="mt-4 leading-relaxed text-slate-600">
              El plan gratis no vence. El lifetime access se paga una vez, desde la app y cuando lo
              necesites: clientes ilimitados, recordatorios de cobro por email e invoices con tu
              logo, sin la marca Registruti.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              Como referencia, Toggl Track Starter cuesta USD 108 por año, todos los años.
            </p>
          </div>
          <div className="grid border-y border-slate-200 sm:grid-cols-2 lg:col-span-8">
            <div className="flex flex-col py-8 sm:pr-8">
              <h3 className="text-xl font-semibold">Gratis</h3>
              <p className="mt-1 text-3xl font-bold tracking-tight">USD 0</p>
              <p className="text-sm text-slate-500">para siempre, sin tarjeta</p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-600">
                {[
                  "Hasta 3 clientes activos",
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
                className="mt-6 rounded-control border border-slate-300 px-5 py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Empezá gratis
              </Link>
            </div>
            <div className="flex flex-col border-t-4 border-brand-600 bg-brand-50 px-6 py-8 sm:border-t-0 sm:border-l sm:border-l-slate-200 sm:px-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                Pago único
              </p>
              <h3 className="mt-1 text-xl font-semibold">Lifetime access</h3>
              <div className="mt-2">
                <LifetimePrice />
              </div>
              <p className="text-sm text-slate-500">pago único, tuyo de por vida</p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-600">
                {[
                  "Todo lo del plan gratis",
                  "Clientes activos ilimitados",
                  "Tu logo en los invoices, sin la marca Registruti",
                  "Recordatorios de cobro por email a tus clientes",
                  "Mejoras de las funciones incluidas",
                  "Se paga una vez y no se renueva",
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
                className="mt-6 rounded-control bg-brand-600 px-5 py-2.5 text-center text-sm font-semibold text-white hover:bg-brand-700"
              >
                Crear cuenta y desbloquear
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* vs Toggl Track */}
      <section id="vs-toggl" className="scroll-mt-20 border-t border-slate-200">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">
            Registruti vs. Toggl Track
          </h2>
          <p className="mt-4 max-w-3xl leading-relaxed text-slate-600">
            Toggl Track es una gran herramienta, pero está pensada (y cobrada) para equipos. Si sos
            freelancer y lo que necesitás es trackear, reportar y facturar, esta es la comparación
            honesta:
          </p>
          <div className="mt-10 overflow-x-auto border border-slate-200">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-4">Criterio</th>
                  <th className="px-5 py-4">
                    <span className="flex items-center gap-1.5 text-brand-600">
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
                        <LifetimePrice variant="compact" lead={`Gratis hasta ${FREE_CLIENT_LIMIT} clientes; ilimitado con un pago único de`} />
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
          <p className="mt-6 max-w-3xl text-sm leading-relaxed text-slate-500">
            Toggl Track tiene cronómetro en segundo plano y apps nativas, y Registruti no.
            Registruti arma el invoice desde tus horas, en español y sin los USD 120 al año de
            Toggl.
          </p>
          <p className="mt-4">
            <Link href="/alternativa-toggl-track" className={`text-sm ${TEXT_LINK}`}>
              Ver la comparación completa: Registruti como alternativa a Toggl Track →
            </Link>
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 border-t border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 lg:grid-cols-12">
          <h2 className="text-3xl font-semibold leading-tight sm:text-4xl lg:col-span-4">
            Lo que preguntan antes de mandar el primer invoice
          </h2>
          <div className="divide-y divide-slate-200 border-y border-slate-200 lg:col-span-8">
            {FAQS.map((faq) => (
              <details key={faq.q} className="group py-5">
                <summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-3">
                    {faq.q}
                    <span
                      className="text-lg font-normal text-slate-400 transition group-open:rotate-45"
                      aria-hidden
                    >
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
                    <Link href={faq.link.href} className={TEXT_LINK}>
                      {faq.link.label} →
                    </Link>
                  </p>
                ) : null}
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Casos de uso: landings de alta intención. El header no las lleva
          para no recargar la barra; acá y en el footer alcanzan. */}
      <section className="border-t border-slate-200">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-20 lg:grid-cols-12 lg:gap-10">
          <h2 className="text-2xl font-semibold leading-snug lg:col-span-5">
            Si facturás por hora, hay una página para tu caso
          </h2>
          <div className="lg:col-span-7">
            <p className="leading-relaxed text-slate-600">
              El cierre de mes no es el mismo si sos contractor remoto, consultor con varios
              clientes o diseñador con retainers. Cada página cuenta ese flujo, con las mismas
              funciones de Registruti.
            </p>
            <p className="mt-5 flex flex-col gap-2">
              <Link href="/para/developers-contractors" className={TEXT_LINK}>
                Developers y contractors remotos →
              </Link>
              <Link href="/para/consultores" className={TEXT_LINK}>
                Consultores independientes →
              </Link>
              <Link href="/para/disenadores-freelance" className={TEXT_LINK}>
                Diseñadores freelance →
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* Cierre */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="flex flex-col gap-8 border-t-4 border-brand-600 pt-10 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">
              Cargá las horas de este mes y mandá el invoice hoy
            </h2>
            <p className="mt-3 leading-relaxed text-slate-600">
              El cliente se crea en el mismo paso y queda guardado, con su tarifa y su moneda, para
              el mes que viene. Entrás con tu cuenta de Google, sin tarjeta, y funciona en el
              navegador.
            </p>
          </div>
          <Link href="/login" className={`shrink-0 ${PRIMARY_CTA}`}>
            Armá tu primer invoice gratis
          </Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
