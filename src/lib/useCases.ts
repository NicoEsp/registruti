import { CURRENCIES } from "@/lib/types";
import { FREE_CLIENT_LIMIT, LIFETIME_PRICE_ARS } from "@/lib/plan";

/**
 * Landings de casos de uso en `/para/[slug]`.
 *
 * Cada perfil tiene copy propio: el dolor, los pasos y el FAQ salen de ese
 * flujo de trabajo. Comparten estructura (hero, dolores, funciones, FAQ) para
 * no divergir el layout; no comparten frases. Tres páginas con el mismo texto
 * y el nombre cambiado son páginas puente.
 */

// La de publicación no se toca al editar; solo se mueve la de actualización.
export const USE_CASES_PUBLISHED = "2026-12-26";
export const USE_CASES_UPDATED = "2026-12-27";

export const CURRENCY_LIST = CURRENCIES.join(", ");
export const CURRENCY_COUNT = CURRENCIES.length;

const FREE_PLAN = `hasta ${FREE_CLIENT_LIMIT} clientes activos e invoices ilimitados`;
const LIFETIME = `ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")}`;

export interface UseCaseFaq {
  q: string;
  a: string;
  link?: { href: string; label: string };
}

export interface UseCaseLink {
  href: string;
  label: string;
}

export interface UseCase {
  slug: string;
  /** Etiqueta corta para footer, breadcrumbs y el índice de perfiles. */
  navLabel: string;
  /** `<title>` sin la plantilla `| Registruti`. */
  title: string;
  description: string;
  keywords: string[];
  breadcrumbLabel: string;
  eyebrow: string;
  h1: string;
  subtitle: string;
  statement: string;
  painsTitle: string;
  painsIntro: string;
  pains: { title: string; body: string }[];
  stepsTitle: string;
  stepsIntro: string;
  steps: { title: string; body: string }[];
  featuresTitle: string;
  features: { title: string; body: string }[];
  faqTitle: string;
  faqs: UseCaseFaq[];
  related: UseCaseLink[];
  ctaTitle: string;
  ctaBody: string;
}

export const USE_CASES: UseCase[] = [
  {
    slug: "developers-contractors",
    navLabel: "Developers y contractors",
    title: "Horas e invoice para developers contractors",
    description:
      "Registrá horas remotas en USD o EUR, mirá el total facturable y lo pendiente, y mandá el invoice en PDF con link público. También desde Cursor.",
    keywords: [
      "control de horas contractor",
      "facturar horas al exterior developer",
      "invoice contractor remoto",
      "time tracker para developers",
      "registrar horas desde Cursor",
      "MCP time tracking",
    ],
    breadcrumbLabel: "Developers y contractors",
    eyebrow: "Developers y contractors remotos",
    h1: "Facturá las horas que le hacés a clientes de afuera",
    subtitle:
      "Si laburás remoto y cobrás en USD o EUR, el problema no es anotar horas. Es llegar a fin de mes con el total, lo que todavía no facturaste y un invoice que el cliente pueda abrir sin pedirte el detalle por mail.",
    statement:
      "Una planilla te dice que trabajaste. El cliente de afuera necesita otra cosa: el detalle de cada día, la tarifa y cómo pagarte.",
    painsTitle: "Lo que se complica cuando facturás horas al exterior",
    painsIntro:
      "El contractor remoto suele tener uno o dos clientes, tarifa en dólares o euros, y un cierre de mes que se arma a las apuradas. Estas son las fricciones que aparecen una y otra vez.",
    pains: [
      {
        title: "Las horas del viernes no llegan a la planilla",
        body: "Cerraste el ticket, seguiste con el siguiente y el registro quedó para “después”. A fin de mes reconstruís la semana de memoria, y las horas cortas —un hotfix, una call, un review— son las primeras que se pierden.",
      },
      {
        title: "USD de un lado, EUR del otro, y la cuenta a mano",
        body: "Un cliente te paga en dólares y otro en euros. Si la herramienta asume una sola moneda, terminás convirtiendo en una hoja aparte y el invoice sale con un número que después tenés que explicar.",
      },
      {
        title: "El cliente pide el detalle y mandás un PDF armado a último momento",
        body: "Sin un documento con fecha, descripción y horas, cada cobro se vuelve un ida y vuelta. El invoice tiene que salir de las horas que ya cargaste, no de un Word que rehacés cada mes.",
      },
      {
        title: "Estás en Cursor o Claude y no querés abrir otra app para cargar 2 horas",
        body: "El día se te va en el editor. Si para registrar el bloque tenés que cambiar de pestaña, buscar el cliente y completar un form, muchas veces no lo hacés.",
      },
    ],
    stepsTitle: "De las horas del día al invoice, sin planilla",
    stepsIntro:
      "Registruti está armada para ese cierre: cargás, mirás qué falta facturar y mandás el documento. El mes que viene ya tenés el cliente, la tarifa y cómo cobrás.",
    steps: [
      {
        title: "Creá el cliente con su tarifa y su moneda",
        body: `Cada cliente lleva su tarifa por hora y su moneda. Hay ${CURRENCY_COUNT}: ${CURRENCY_LIST}. Le cobrás en USD a uno y en EUR a otro sin convertir a mano.`,
      },
      {
        title: "Cargá el día, la semana, o pedíselo al asistente",
        body: "Anotás bloques de 15 minutos a 8 horas, o completás la semana en una sola pantalla. Si estás en Cursor, Claude o Claude Code, conectás el servidor MCP y le pedís “cargá 2 horas de hoy para Acme”.",
      },
      {
        title: "Mirá el total facturable y lo pendiente de facturar",
        body: "El reporte del período te muestra horas, total facturable y pendiente de facturar, por cliente. Lo ya facturado conserva la tarifa de su invoice: si después actualizás honorarios, el mes cerrado no se mueve.",
      },
      {
        title: "Armá el invoice y mandá el PDF o el link",
        body: "Elegís cliente y período. El invoice sale con una línea por día, la tarifa, el total y tus datos de cobro (Wise, PayPal, transferencia). Lo bajás en PDF o le mandás el link público: el cliente lo abre sin crear cuenta.",
      },
    ],
    featuresTitle: "Lo que usa un contractor remoto, sin vueltas",
    features: [
      {
        title: "Carga diaria o la semana de una vez",
        body: "Si ya sabés las horas, completás los días en una grilla. Si preferís el día a día, está el tracker. Escribís 2, 2.5, 2:30 o 150m. No hay cronómetro: cargás cuando cerrás el bloque.",
      },
      {
        title: "MCP para registrar horas desde Cursor o Claude",
        body: "Registruti tiene servidor MCP integrado. Lo conectás con un clic (OAuth, sin copiar tokens) y cargás o consultás horas desde la conversación. El tutorial está en el blog.",
      },
      {
        title: "Reportes por período, en la moneda de cada cliente",
        body: "Filtrás semana, mes o un rango. Ves total facturable y pendiente de facturar. Nunca se suman monedas distintas: USD y EUR quedan cada uno en su línea. También exportás CSV.",
      },
      {
        title: "Invoice con PDF y link público",
        body: "Numeración automática, estados (borrador, enviado, pagado) y vencimiento opcional. El link público muestra el detalle por día. No reemplaza la factura fiscal: en Argentina, si el servicio se usa en el exterior, esa es la factura E.",
      },
      {
        title: "Plan gratis para arrancar, Lifetime si sumás clientes",
        body: `El plan gratis no vence: ${FREE_PLAN}. Si necesitás más, el Lifetime es un pago único de ${LIFETIME}, sin suscripción mensual.`,
      },
    ],
    faqTitle: "Preguntas de developers y contractors",
    faqs: [
      {
        q: "¿Puedo facturar en USD y en EUR a la vez?",
        a: `Sí. Cada cliente tiene su tarifa y su moneda. Hay ${CURRENCY_COUNT} monedas: ${CURRENCY_LIST}. Los reportes no mezclan monedas: cada total queda en la del cliente.`,
      },
      {
        q: "¿Puedo cargar horas desde Cursor o Claude?",
        a: "Sí. Registruti tiene un servidor MCP integrado. Lo agregás como conector en Claude (web, escritorio o celular), Claude Code, Cursor u otro cliente MCP, autorizás el acceso con tu cuenta y le pedís cosas como “cargá 2 horas de hoy para Acme” o “¿qué me falta facturar?”. No hay que instalar nada ni copiar tokens.",
        link: { href: "/blog/mcp", label: "Tutorial para conectar Registruti por MCP" },
      },
      {
        q: "¿El invoice de Registruti reemplaza la factura E?",
        a: "No. El invoice es el documento comercial: horas, tarifa, total y cómo pagarte. La factura electrónica de ARCA (factura E si el servicio se usa en el exterior) la seguís emitiendo aparte, con el mismo total. Lo habitual es mandar los dos.",
        link: {
          href: "/blog/factura-e-servicios-al-exterior",
          label: "Cómo hacer la factura E para servicios al exterior",
        },
      },
      {
        q: "¿Qué pasa si cambio la tarifa después de facturar?",
        a: "El invoice guarda la tarifa y la moneda del momento en que lo emitiste. El reporte usa esa tarifa histórica para lo ya facturado. Lo pendiente de facturar va con la tarifa actual del cliente.",
      },
      {
        q: "¿El plan gratis me alcanza si tengo uno o dos clientes del exterior?",
        a: `Sí. El plan gratis incluye ${FREE_PLAN}, con tarifas, reportes, invoices en PDF, link público y conexión MCP. Si más adelante sumás clientes, el Lifetime se paga una sola vez: ${LIFETIME}.`,
        link: { href: "/precios", label: "Ver precios" },
      },
      {
        q: "¿Tiene cronómetro?",
        a: "No. Cargás bloques de 15 minutos a 8 horas, al cerrar el día o cuando cortás el bloque. Para un contractor que ya sabe cuánto estuvo en cada cliente, suele ser más rápido que un timer que hay que acordarse de prender.",
      },
    ],
    related: [
      { href: "/blog/mcp", label: "Cómo conectar Registruti a Claude y Cursor con MCP" },
      {
        href: "/blog/factura-e-servicios-al-exterior",
        label: "Factura E para exportar servicios: cómo hacerla en ARCA",
      },
      {
        href: "/blog/invoice-para-clientes-del-exterior",
        label: "Cómo hacer un invoice para clientes del exterior",
      },
      { href: "/blog/horas-facturables", label: "Horas facturables: qué son y cómo calcularlas" },
      {
        href: "/calculadora-de-horas-trabajadas",
        label: "Calculadora de horas trabajadas",
      },
      { href: "/cuanto-cobrar-por-hora", label: "Cuánto cobrar por hora como freelance" },
      { href: "/precios", label: "Precios: plan gratis o Lifetime" },
      { href: "/invoice-de-ejemplo", label: "Ver un invoice de ejemplo" },
    ],
    ctaTitle: "Cargá las horas de este mes y mandá el invoice",
    ctaBody:
      "Creás la cuenta con Google, das de alta el cliente con su tarifa en USD o EUR y cargás lo que ya trabajaste. El invoice sale de esas horas. Sin tarjeta.",
  },
  {
    slug: "consultores",
    navLabel: "Consultores",
    title: "Horas e invoices para consultores",
    description:
      "Varios clientes, cada uno con su tarifa y moneda. Reportes con total facturable y pendiente, tarifa congelada por invoice y link para auditar.",
    keywords: [
      "control de horas consultores",
      "facturar horas consultoría",
      "invoice consultor independiente",
      "bolsa de horas consultor",
      "tarifa por cliente consultoría",
      "reporte de horas por cliente",
    ],
    breadcrumbLabel: "Consultores",
    eyebrow: "Consultores independientes",
    h1: "Cada cliente, su tarifa. Cada invoice, la tarifa de ese momento.",
    subtitle:
      "Si cobrás por hora o por bolsa de horas, el lío aparece cuando tenés varios clientes, distintas monedas, y actualizás honorarios a mitad de año. El invoice viejo no puede cambiar de número.",
    statement:
      "Consultoría se cobra por hora o por un paquete pactado. En los dos casos necesitás el mismo dato: cuántas horas lleva cada cliente y cuánto falta facturar.",
    painsTitle: "Lo que se desarma cuando llevás varios clientes de consultoría",
    painsIntro:
      "Un consultor independiente no tiene un solo precio. Tiene una tarifa por cliente, a veces una bolsa de horas, y un cierre donde alguien del otro lado quiere ver el detalle.",
    pains: [
      {
        title: "Cada cliente tiene su tarifa, y a veces su moneda",
        body: "Uno paga en pesos, otro en dólares, otro negoció un número distinto el año pasado. Si todo vive en una sola tarifa, el reporte miente y el invoice sale con el precio equivocado.",
      },
      {
        title: "La bolsa de horas se controla a ojo",
        body: "Pactaste un tope mensual o un paquete. Sin un registro por cliente y por período, no sabés si ya cubriste las horas, si te pasaste, o qué quedó sin facturar. Registruti no lleva un saldo de bolsa: lleva las horas y el pendiente, para que esa cuenta la hagas contra lo que acordaste.",
      },
      {
        title: "Subís honorarios y el invoice anterior no puede moverse",
        body: "Cobraste marzo a una tarifa y en abril actualizaste. Si el sistema recalcula todo con el precio nuevo, el histórico deja de coincidir con lo que el cliente ya pagó.",
      },
      {
        title: "El cliente quiere auditar el detalle sin crear una cuenta",
        body: "En consultoría el detalle importa: qué día, qué reunión, cuánto duró. Pedirle al cliente que se registre en tu herramienta es fricción. Un link público alcanza.",
      },
    ],
    stepsTitle: "Cómo llevar horas, tarifas e invoices de varios clientes",
    stepsIntro:
      "El flujo es el mismo si cobrás por hora o si descontás de una bolsa: registrás, mirás el período y facturás lo pendiente. La tarifa queda pegada al invoice.",
    steps: [
      {
        title: "Cargá cada cliente con su tarifa y su moneda",
        body: `Alta de cliente con tarifa por hora y moneda propia. Hay ${CURRENCY_COUNT} monedas (${CURRENCY_LIST}). El plan gratis cubre ${FREE_PLAN}; si llevás más clientes activos, el Lifetime los desbloquea.`,
      },
      {
        title: "Registrá cada bloque con una descripción corta",
        body: "Reunión, diagnóstico, taller, seguimiento: la descripción es lo que el cliente va a leer en el invoice. Podés marcar horas como no facturables si ese bloque no entra en lo pactado.",
      },
      {
        title: "Cerrá el período con el reporte",
        body: "Filtrás el mes o el rango. Ves total facturable y pendiente de facturar por cliente, cada uno en su moneda. Si cobrás por bolsa, comparás esas horas con el tope que acordaste.",
      },
      {
        title: "Emití el invoice y mandá el link",
        body: "El invoice toma las horas todavía no facturadas, aplica la tarifa actual del cliente y guarda esa tarifa. Si después actualizás honorarios, los invoices ya emitidos no cambian. El cliente abre el link sin crear cuenta y baja el PDF.",
      },
    ],
    featuresTitle: "Funciones que importan cuando cobrás por hora o por bolsa",
    features: [
      {
        title: "Tarifa y moneda por cliente",
        body: `Cada cliente es independiente. Podés tener uno en ARS, otro en USD y otro en EUR. Hay ${CURRENCY_COUNT} monedas. Los montos no se convierten ni se suman entre sí.`,
      },
      {
        title: "Tarifa histórica congelada por invoice",
        body: "Al emitir, el invoice guarda la tarifa y la moneda de ese momento. El reporte usa esa tarifa para lo ya facturado. Actualizar honorarios no reescribe lo que ya cobraste.",
      },
      {
        title: "Total facturable y pendiente de facturar",
        body: "El reporte del período separa lo que ya tiene invoice de lo que todavía no. Sirve para cerrar el mes y, si trabajás con bolsa, para ver cuántas horas lleva el cliente.",
      },
      {
        title: "Link público para que el cliente audite",
        body: "Cada invoice tiene un link. El cliente ve cada día, la descripción, la tarifa, el total y cómo pagarte, sin crear cuenta. También puede bajar el PDF.",
      },
      {
        title: "Horas facturables y no facturables",
        body: "No todo lo que hacés para un cliente se cobra. Marcás la entrada y el reporte separa las horas facturables. El invoice solo toma las que corresponden.",
      },
    ],
    faqTitle: "Preguntas de consultores independientes",
    faqs: [
      {
        q: "¿Puedo tener clientes con distintas tarifas y monedas?",
        a: `Sí. Cada cliente tiene su tarifa por hora y su moneda. Hay ${CURRENCY_COUNT} monedas: ${CURRENCY_LIST}. El reporte muestra cada moneda por separado.`,
      },
      {
        q: "¿Registruti lleva el saldo de una bolsa de horas?",
        a: "No hay un contador de “horas restantes de la bolsa”. Lo que sí hace: registra las horas por cliente, te muestra el total facturable y lo pendiente de facturar del período, y arma el invoice con ese detalle. El tope de la bolsa lo comparás vos contra ese reporte.",
        link: { href: "/blog/cobrar-por-hora-o-por-proyecto", label: "Cobrar por hora, por proyecto o con retainer" },
      },
      {
        q: "¿Si actualizo la tarifa, cambian los invoices anteriores?",
        a: "No. Cada invoice guarda la tarifa y la moneda con las que se emitió. El reporte usa esa tarifa histórica para las horas ya facturadas. Lo pendiente de facturar se calcula con la tarifa actual del cliente.",
      },
      {
        q: "¿El cliente necesita una cuenta para ver el detalle?",
        a: "No. Cada invoice tiene un link público. Lo abrís, se lo mandás y ve el detalle de horas, la tarifa y el total. También puede descargar el PDF.",
        link: { href: "/invoice-de-ejemplo", label: "Ver un invoice de ejemplo" },
      },
      {
        q: "¿Qué incluye el plan gratis si tengo varios clientes?",
        a: `El plan gratis no vence e incluye ${FREE_PLAN}, con tarifas, reportes, invoices en PDF, link público y MCP. Si llevás más clientes activos, el Lifetime es un pago único de ${LIFETIME}, sin suscripción.`,
        link: { href: "/precios", label: "Ver precios" },
      },
      {
        q: "¿Puedo exportar las horas para mi contador o para el cliente?",
        a: "Sí. Los reportes se exportan a CSV con horas y montos por cliente y por día. El invoice en PDF es el documento que le mandás al cliente junto con el link.",
      },
    ],
    related: [
      {
        href: "/blog/cobrar-por-hora-o-por-proyecto",
        label: "¿Cobrar por hora o por proyecto? Cómo decidir y cotizar",
      },
      { href: "/blog/horas-facturables", label: "Horas facturables: qué son y cómo calcularlas" },
      { href: "/cuanto-cobrar-por-hora", label: "Calculadora: cuánto cobrar por hora" },
      {
        href: "/calculadora-de-horas-trabajadas",
        label: "Calculadora de horas trabajadas",
      },
      {
        href: "/blog/invoice-para-clientes-del-exterior",
        label: "Cómo hacer un invoice para clientes del exterior",
      },
      { href: "/blog/control-de-horas-trabajadas", label: "Control de horas trabajadas: guía y planilla" },
      { href: "/precios", label: "Precios: plan gratis o Lifetime" },
      { href: "/invoice-de-ejemplo", label: "Ver un invoice de ejemplo" },
    ],
    ctaTitle: "Cargá tus clientes y cerrá el mes con el reporte",
    ctaBody:
      "Creás la cuenta, das de alta cada cliente con su tarifa y empezás a registrar. El primer invoice sale de esas horas, con link para que el cliente lo revise. Sin tarjeta.",
  },
  {
    slug: "disenadores-freelance",
    navLabel: "Diseñadores freelance",
    title: "Horas e invoice para diseñadores freelance",
    description:
      "Registrá rondas de cambios, separá clientes en ARS y USD, mirá lo pendiente de facturar y mandá un invoice prolijo con el detalle de cada día.",
    keywords: [
      "control de horas diseñador freelance",
      "facturar horas diseño UX UI",
      "invoice diseñador freelance",
      "retainer diseño freelance",
      "rondas de cambios facturables",
      "time tracker para diseñadores",
    ],
    breadcrumbLabel: "Diseñadores freelance",
    eyebrow: "Diseñadores UX/UI, producto o creativos",
    h1: "Las rondas de cambios también son horas. Que no se pierdan.",
    subtitle:
      "Si llevás varios clientes o retainers en ARS y USD, el trabajo que no llega al invoice suele ser el chico: un ajuste, un feedback, una vuelta más sobre la misma pantalla.",
    statement:
      "El diseño no se corta cuando entregás el archivo. Se corta cuando cerrás la ronda. Si esa hora no queda anotada, no entra en el invoice.",
    painsTitle: "Dónde se escapan las horas en un estudio de una persona",
    painsIntro:
      "Un diseñador freelance suele mezclar proyecto cerrado, retainer y clientes en dos monedas. El registro tiene que aguantar las rondas, no solo los días de producción.",
    pains: [
      {
        title: "Las rondas de cambios no se anotan",
        body: "El cliente pide “un par de ajustes”. Son 40 minutos hoy, 25 mañana, una call el jueves. Si no queda cada bloque con su descripción, a fin de mes solo recordás la entrega grande.",
      },
      {
        title: "Un cliente en pesos, un retainer en dólares",
        body: "Cobrás en ARS al local y en USD al de afuera. Mezclar las dos monedas en una planilla es la forma más rápida de mandar un total que no cierra.",
      },
      {
        title: "No sabés cuánto queda por facturar del retainer",
        body: "El retainer se siente “ya cobrado” hasta que mirás las horas. Sin un pendiente de facturar por cliente, no ves si el mes ya está cubierto o si hay trabajo que todavía no entró en un invoice.",
      },
      {
        title: "El invoice tiene que verse tan prolijo como el trabajo",
        body: "Mandar un Excel o un PDF armado a mano baja el tono de todo lo anterior. El cliente tiene que poder abrir el detalle por día, ver la tarifa y el total, y saber cómo pagarte.",
      },
    ],
    stepsTitle: "De la ronda de cambios al invoice del mes",
    stepsIntro:
      "Registruti no tiene un módulo de “rondas”: cada ajuste es una entrada de tiempo, con cliente, duración y descripción. Eso alcanza para que no se pierda y para que el invoice lo muestre.",
    steps: [
      {
        title: "Separá cada cliente con su moneda",
        body: `Un cliente, una tarifa, una moneda. Hay ${CURRENCY_COUNT}: ${CURRENCY_LIST}. El de ARS y el de USD no se mezclan en el reporte ni en el invoice.`,
      },
      {
        title: "Cargá cada ronda como horas del cliente",
        body: "Descripción corta: “ajustes home”, “feedback cliente”, “segunda vuelta onboarding”. Bloques de 15 minutos. Si un bloque no se cobra, lo marcás como no facturable y igual queda el registro.",
      },
      {
        title: "Mirá qué queda por facturar",
        body: "El reporte del período te muestra total facturable y pendiente de facturar, por cliente. En un retainer, eso es lo que contrastás con las horas o el alcance que pactaste.",
      },
      {
        title: "Mandá el invoice con el detalle",
        body: "El invoice lista cada día, la descripción, la tarifa y el total en la moneda del cliente. PDF o link público: lo abre sin crear cuenta. El invoice de ejemplo del sitio es el de Mariana, diseñadora UX que le factura en dólares a un estudio.",
      },
    ],
    featuresTitle: "Lo que un diseñador freelance usa para no regalar rondas",
    features: [
      {
        title: "Una entrada por bloque, con descripción",
        body: "Cada ronda queda con fecha, duración y qué se hizo. El invoice muestra esas líneas. El cliente ve el trabajo, no un total opaco.",
      },
      {
        title: "Facturable o no, sin perder el registro",
        body: "Hay horas de diseño que no se cobran: una cortesía, un error tuyo, una exploración. Las marcás y el reporte las separa. Siguen existiendo; no inflan el invoice.",
      },
      {
        title: "Clientes en ARS y en USD, cada uno por su lado",
        body: `Tarifa y moneda por cliente. ${CURRENCY_COUNT} monedas, entre ellas ARS, USD y EUR. Los totales del reporte van por moneda, nunca sumados.`,
      },
      {
        title: "Pendiente de facturar, para cerrar el retainer",
        body: "Ves lo facturable del período y lo que todavía no tiene invoice. Sirve para el proyecto por hora y para el retainer: el registro mensual es lo que evita la sensación de “¿en qué se fueron las horas?”.",
      },
      {
        title: "Invoice prolijo, con PDF y link",
        body: "Sale de las horas cargadas: numeración, detalle por día, datos de cobro al pie. El cliente lo abre desde el link, sin cuenta. No reemplaza la factura fiscal de tu país.",
      },
    ],
    faqTitle: "Preguntas de diseñadores freelance",
    faqs: [
      {
        q: "¿Puedo registrar rondas de cambios como horas facturables?",
        a: "Sí. Cada ronda es una entrada de tiempo: cliente, duración y una descripción corta. No hay un tipo especial de “ronda”; el invoice lista esas entradas igual que el resto de las horas. Si una vuelta no se cobra, la marcás como no facturable.",
      },
      {
        q: "¿Puedo tener un cliente en ARS y otro en USD?",
        a: `Sí. Cada cliente tiene su tarifa y su moneda. Hay ${CURRENCY_COUNT} monedas: ${CURRENCY_LIST}. El reporte no suma pesos con dólares.`,
      },
      {
        q: "¿Sirve si trabajo con retainers?",
        a: "Sí, para el registro. Cargás las horas del mes contra ese cliente y el reporte te muestra el total facturable y lo pendiente de facturar. Registruti no descuenta un cupo de retainer: te da las horas y el detalle para que armes el invoice o para que el cliente vea en qué se fue el mes.",
        link: { href: "/blog/cobrar-por-hora-o-por-proyecto", label: "Cuándo conviene un retainer mensual" },
      },
      {
        q: "¿Cómo veo cuánto me queda por facturar?",
        a: "En Reportes, filtrás el período. “Pendiente de facturar” son las horas facturables que todavía no están en ningún invoice, con el monto en la moneda de cada cliente. “Total facturable” incluye también lo ya facturado.",
      },
      {
        q: "¿El cliente puede ver el detalle sin registrarse?",
        a: "Sí. Cada invoice tiene un link público con el detalle por día, la tarifa, el total y cómo pagarte. También puede bajar el PDF.",
        link: { href: "/invoice-de-ejemplo", label: "Ver el invoice de ejemplo" },
      },
      {
        q: "¿Cuánto sale si tengo más de tres clientes?",
        a: `El plan gratis cubre ${FREE_PLAN} y no vence. Si llevás más clientes activos, el Lifetime es un pago único de ${LIFETIME}, sin suscripción mensual.`,
        link: { href: "/precios", label: "Ver precios" },
      },
    ],
    related: [
      { href: "/blog/horas-facturables", label: "Horas facturables: qué son y cómo calcularlas" },
      {
        href: "/blog/cobrar-por-hora-o-por-proyecto",
        label: "¿Cobrar por hora, por proyecto o con retainer?",
      },
      { href: "/cuanto-cobrar-por-hora", label: "Calculadora: cuánto cobrar por hora" },
      {
        href: "/calculadora-de-horas-trabajadas",
        label: "Calculadora de horas trabajadas",
      },
      {
        href: "/blog/invoice-para-clientes-del-exterior",
        label: "Cómo hacer un invoice para clientes del exterior",
      },
      { href: "/blog/control-de-horas-trabajadas", label: "Control de horas trabajadas: guía y planilla" },
      { href: "/precios", label: "Precios: plan gratis o Lifetime" },
      { href: "/invoice-de-ejemplo", label: "Ver un invoice de ejemplo" },
    ],
    ctaTitle: "Anotá la próxima ronda y facturá el mes con el detalle",
    ctaBody:
      "Creás la cuenta, das de alta el cliente con su tarifa en ARS o USD y cargás lo que ya hiciste. El invoice sale de esas horas. Sin tarjeta.",
  },
];

export function getUseCase(slug: string): UseCase | undefined {
  return USE_CASES.find((item) => item.slug === slug);
}

export function otherUseCases(slug: string): UseCase[] {
  return USE_CASES.filter((item) => item.slug !== slug);
}
