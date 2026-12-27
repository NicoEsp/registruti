/**
 * Navegación de las páginas públicas (landing, comparativas, calculadora, blog).
 *
 * Fuente única para header y footer: si un link no está acá, no está en la
 * navegación. El header se queda con lo mínimo (tres destinos + un CTA) y el
 * footer absorbe el resto, que es donde viven los links internos que necesita
 * el crawleo.
 *
 * Los anchors van con `/` adelante a propósito: los mismos componentes se
 * renderizan en la landing y fuera de ella, así que `/#funcionalidades` tiene
 * que funcionar desde cualquier página. "Precios" apunta a `/precios`, la
 * página indexable; la sección de la home conserva su ancla `#precios`.
 */

export type NavLink = { href: string; label: string };

/** Header. Tres links: cualquier cosa extra vuelve a romper el layout. */
export const PRIMARY_NAV: NavLink[] = [
  { href: "/precios", label: "Precios" },
  { href: "/cuanto-cobrar-por-hora", label: "Calculadora" },
  { href: "/blog", label: "Blog" },
];

/**
 * CTA único de la navegación. `/login` resuelve alta y reingreso con el mismo
 * botón de Google, así que tener "Iniciar sesión" al lado era el mismo link
 * dos veces; el acceso para quien ya tiene cuenta queda en el footer.
 */
export const NAV_CTA: NavLink = { href: "/login", label: "Empezá gratis" };

/**
 * El footer es la red de enlaces internos del sitio: cada página pública lo
 * lleva, así que lo que está acá recibe un enlace desde todas. Por eso entran
 * las herramientas y las guías que tienen que rankear (las dos calculadoras,
 * la guía de control de horas, el tutorial de MCP) y no solo la navegación
 * de producto.
 */
export const FOOTER_NAV: { title: string; links: NavLink[] }[] = [
  {
    title: "Producto",
    links: [
      { href: "/#funcionalidades", label: "Funcionalidades" },
      { href: "/#como-funciona", label: "Cómo funciona" },
      { href: "/precios", label: "Precios" },
      { href: "/time-tracker-gratis", label: "Time tracker gratis" },
      { href: "/blog/mcp", label: "Conectar con Claude (MCP)" },
      { href: "/login", label: "Iniciar sesión" },
    ],
  },
  {
    title: "Para quién",
    links: [
      { href: "/para/developers-contractors", label: "Developers y contractors" },
      { href: "/para/consultores", label: "Consultores" },
      { href: "/para/disenadores-freelance", label: "Diseñadores freelance" },
    ],
  },
  {
    title: "Recursos",
    links: [
      { href: "/cuanto-cobrar-por-hora", label: "Cuánto cobrar por hora" },
      { href: "/calculadora-de-horas-trabajadas", label: "Calculadora de horas trabajadas" },
      { href: "/blog/control-de-horas-trabajadas", label: "Control de horas trabajadas" },
      { href: "/blog", label: "Blog" },
      { href: "/#faq", label: "Preguntas frecuentes" },
    ],
  },
  {
    title: "Comparativas",
    links: [
      { href: "/alternativa-toggl-track", label: "Alternativa a Toggl Track" },
      { href: "/alternativa-clockify", label: "Alternativa a Clockify" },
      { href: "/alternativa-harvest", label: "Alternativa a Harvest" },
      { href: "/blog/mejores-time-trackers-freelancers", label: "Mejores time trackers" },
    ],
  },
];

export const LEGAL_NAV: NavLink[] = [
  { href: "/terms", label: "Términos" },
  { href: "/privacy", label: "Privacidad" },
];
