import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { POSTS } from "@/lib/blog";

// Fechas de última edición REAL del contenido.
//
// Importante: acá nunca va `new Date()`. El sitemap se genera en build, así que
// `new Date()` significa "la fecha del último deploy": cada deploy —aunque solo
// toque CSS o una ruta de la app— le avisaría a Google que estas páginas
// cambiaron. Google descarta el <lastmod> de los sitios que lo reportan mal, y
// las URLs quedan dando vueltas en "detectada / pendiente" sin terminar de
// indexarse. Al editar de verdad una de estas páginas, actualizá su fecha acá.
// 24/10: auditoría SEO. Home: bloque de las dos calculadoras y FAQ enlazada a
// la guía de control de horas. Landings: title y H2 del veredicto propios.
// Calculadora de tarifa: title, description y enlaces a la de horas.
// 10/12: enlace desde los rangos en dólares a las guías de monotributo e invoice.
// 11/12: enlace a las guías de horas facturables y de Toggl 2.0.
// 14/12: titles de las dos calculadoras, tabla de horas por semana y CTA de Lifetime.
// 26/12: landings /para/* y enlaces internos desde la home y las calculadoras.
// 27/12: qué incluye el Lifetime, en la home y en /precios. Invoices ilimitados
// en el plan gratis: home, /precios, comparativas, time tracker gratis y /para/*.
// 28/12: el Lifetime suma logo propio e invoices sin marca, en la home y /precios.
const HOME_UPDATED = "2026-12-28";
const PRECIOS_UPDATED = "2026-12-28";
const TOGGL_UPDATED = "2026-12-27";
const CLOCKIFY_UPDATED = "2026-12-27";
const HARVEST_UPDATED = "2026-12-27";
const RATE_CALC_UPDATED = "2026-12-26";
const HOURS_CALC_UPDATED = "2026-12-26";
const TIME_TRACKER_UPDATED = "2026-12-27";
const USE_CASES_UPDATED = "2026-12-27";
// Coincide con el "Última actualización" que muestran las páginas legales.
const LEGAL_UPDATED = "2026-07-02";

// El índice del blog cambia cuando se publica un post, así que su lastmod es la
// fecha del post más reciente: se mantiene solo al sumar artículos.
// La semilla sale del propio blog, no de HOME_UPDATED: si algún día todos los
// posts quedan por debajo de la fecha de la home, /blog reportaría la fecha de
// la home en vez de la de su contenido.
const postUpdated = (post: (typeof POSTS)[number]) => post.updatedISO ?? post.dateISO;
const BLOG_UPDATED = POSTS.reduce(
  (latest, post) => (postUpdated(post) > latest ? postUpdated(post) : latest),
  POSTS.length ? postUpdated(POSTS[0]) : HOME_UPDATED
);

export default function sitemap(): MetadataRoute.Sitemap {
  const posts: MetadataRoute.Sitemap = POSTS.map((post) => ({
    url: `${SITE_URL}/blog/${post.slug}`,
    lastModified: new Date(postUpdated(post)),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  // Solo URLs canónicas, indexables y con contenido propio. /login queda afuera
  // a propósito: es una pantalla de auth sin contenido rastreable y lleva
  // noindex (src/app/login/layout.tsx). Sigue siendo rastreable y linkeada
  // desde el footer, que es lo que Google necesita para leer ese noindex.
  return [
    {
      url: `${SITE_URL}/`,
      lastModified: new Date(HOME_UPDATED),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/precios`,
      lastModified: new Date(PRECIOS_UPDATED),
      changeFrequency: "monthly",
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/alternativa-toggl-track`,
      lastModified: new Date(TOGGL_UPDATED),
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/cuanto-cobrar-por-hora`,
      lastModified: new Date(RATE_CALC_UPDATED),
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/calculadora-de-horas-trabajadas`,
      lastModified: new Date(HOURS_CALC_UPDATED),
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/time-tracker-gratis`,
      lastModified: new Date(TIME_TRACKER_UPDATED),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/alternativa-clockify`,
      lastModified: new Date(CLOCKIFY_UPDATED),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/alternativa-harvest`,
      lastModified: new Date(HARVEST_UPDATED),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/para/developers-contractors`,
      lastModified: new Date(USE_CASES_UPDATED),
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/para/consultores`,
      lastModified: new Date(USE_CASES_UPDATED),
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/para/disenadores-freelance`,
      lastModified: new Date(USE_CASES_UPDATED),
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/blog`,
      lastModified: new Date(BLOG_UPDATED),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...posts,
    {
      url: `${SITE_URL}/terms`,
      lastModified: new Date(LEGAL_UPDATED),
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${SITE_URL}/privacy`,
      lastModified: new Date(LEGAL_UPDATED),
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];
}
