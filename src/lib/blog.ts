// Registro de artículos del blog. Solo metadata (para el índice, el SEO y el
// sitemap); el cuerpo de cada artículo es un componente aparte, mapeado por
// slug en src/app/blog/[slug]/page.tsx. Para sumar un post: agregá una entrada
// acá y su componente en el mapa del route.

export interface BlogFaq {
  q: string;
  a: string;
}

export interface BlogPost {
  slug: string;
  /** Título visible (H1) y, salvo que haya `metaTitle`, base del <title>. */
  title: string;
  /**
   * <title> exacto, sin la plantilla "| Registruti" del layout. Solo para los
   * posts cuyo título con marca pasa los 60 caracteres: Google corta a unos
   * 580 px y el final del título (que acá es la marca, o el año) desaparece.
   */
  metaTitle?: string;
  /**
   * Meta description, Open Graph y Twitter. Si falta, se usa `description`.
   * El H1, el lead del post, el índice del blog y el RSS siguen en `description`.
   */
  metaDescription?: string;
  description: string;
  /** Fecha legible para mostrar (es-AR). */
  date: string;
  /** Fecha ISO (YYYY-MM-DD) para <time> y sitemap. */
  dateISO: string;
  /** Última edición real del contenido (YYYY-MM-DD), si el post se actualizó después de publicarse. */
  updatedISO?: string;
  /** Etiqueta corta de categoría. */
  tag: string;
  /** Minutos estimados de lectura. */
  readingMinutes: number;
  /** Keywords para la meta tag y el JSON-LD del artículo. */
  keywords: string[];
  /**
   * Slugs de los posts que se ofrecen al pie como "Seguí leyendo", en orden.
   * Elegidos a mano por tema, no "los tres primeros de la lista": así cada
   * post recibe enlaces internos desde los que hablan de lo mismo, que es lo
   * que Google usa para entender de qué va y cuánto importa.
   */
  related: string[];
  /**
   * Preguntas frecuentes al pie del post. Se muestran como acordeón y salen
   * como FAQPage en el JSON-LD: la respuesta corta a la pregunta exacta que
   * la gente escribe es lo que Google y las IAs citan.
   */
  faqs?: BlogFaq[];
}

export const POSTS: BlogPost[] = [
  {
    slug: "preguntas-facturar-cliente-extranjero",
    title: "¿Cómo le facturo a un cliente extranjero? Preguntas y respuestas para freelancers",
    // Con la plantilla "| Registruti" el título completo se corta. El <title>
    // queda en la pregunta literal, que es la búsqueda.
    metaTitle: "¿Cómo le facturo a un cliente extranjero? | Registruti",
    description:
      "Respuestas cortas a cómo facturarle a un cliente extranjero: invoice y factura E, monotributo, datos de cobro y qué hace el plan gratis.",
    date: "17 de diciembre de 2026",
    dateISO: "2026-12-17",
    updatedISO: "2026-12-27",
    tag: "Facturación",
    readingMinutes: 7,
    keywords: [
      "cómo le facturo a un cliente extranjero",
      "cómo cobro del exterior siendo monotributista",
      "factura para un cliente extranjero",
      "facturar por horas a un cliente",
      "id impositivo factura e",
      "generador de facturas gratis freelancers exterior",
    ],
    related: [
      "factura-e-servicios-al-exterior",
      "invoice-para-clientes-del-exterior",
      "monotributo-y-cobrar-del-exterior",
    ],
    faqs: [
      {
        q: "¿cómo le facturo a un cliente extranjero y cobro en tiempo y forma?",
        a: "Le mandás un invoice con el detalle de horas, tu tarifa y cómo pagarte, y aparte emitís la factura fiscal que corresponda en ARCA (factura E si el servicio se usa en el exterior). En Registruti elegís cliente y período, y el invoice se arma solo con las horas que cargaste, en PDF y con link público.",
      },
      {
        q: "¿cómo cobro del exterior siendo monotributista?",
        a: "Podés. El monotributista emite factura E cuando el servicio se usa en el exterior. El detalle está en la guía de monotributo y cobrar del exterior.",
      },
      {
        q: "¿qué datos necesita un cliente del exterior para pagarme como contratista?",
        a: "Los datos de cobro que use tu banco o plataforma: titular y cuenta para transferencia, o tu mail o usuario de PayPal o Wise. En Registruti cargás tus medios de cobro y salen al pie del invoice.",
      },
      {
        q: "como hacer una factura para un cliente extranjero",
        a: "El documento comercial es un invoice: tus datos, los del cliente, período, horas, tarifa, total, moneda y datos de pago. El comprobante fiscal es la factura E de ARCA, si el servicio se usa en el exterior. Van los dos con el mismo total.",
      },
      {
        q: "¿cuál es el mejor generador de facturas gratis para freelancers que les facturan a clientes del exterior?",
        a: "Depende de qué necesites. Si querés que el invoice salga de tus horas, Registruti lo hace gratis: sin vencimiento ni tarjeta, hasta 3 clientes activos e invoices ilimitados, con tarifa y moneda por cliente (13 monedas, entre ellas USD). No emite factura fiscal.",
      },
      {
        q: "¿El invoice de Registruti es una factura con validez fiscal?",
        a: "No. Es un documento comercial con el detalle de horas, la tarifa, el monto y tus datos de pago. La factura electrónica de ARCA, DGI, SII o SAT la seguís emitiendo aparte. En Argentina, el comprobante es la factura E si el servicio se usa en el exterior. Si el cliente está en el país, el monotributista emite factura C; si estás en otro régimen, el comprobante que te corresponda (A o B si sos responsable inscripto).",
      },
      {
        q: "¿Mi cliente puede ver las horas que le facturo?",
        a: "Sí, sin crear cuenta, con el link público del invoice.",
      },
      {
        q: "como facturar por horas a un cliente",
        a: "Registrás las horas de cada día por cliente con una descripción corta. Al cerrar el período, las horas se multiplican por la tarifa y armás el invoice. Registruti hace la cuenta y numera los invoices.",
      },
      {
        q: "¿Puedo facturar en pesos y en dólares a la vez?",
        a: "Sí. Cada cliente tiene su tarifa y su moneda: ARS, USD, EUR, GBP, UYU, BRL, CLP, COP, MXN, PEN, PYG, BOB y VES.",
      },
      {
        q: "que es el id impositivo en factura e",
        a: "Es el número fiscal del cliente en su país (VAT, EIN, RFC, NIF). El detalle está en la guía de factura E. El invoice de Registruti no tiene un campo para ese dato.",
      },
    ],
  },
  {
    slug: "horas-facturables",
    title: "Horas facturables: qué son y cómo calcularlas",
    // Title exacto: `metaTitle` es absolute y no pasa por la plantilla.
    metaTitle: "Horas facturables: fórmula, ejemplos y cómo calcular | Registruti",
    description:
      "Qué es una hora facturable, cómo calcular las horas facturables y la tarifa efectiva, y cómo armar el reporte de horas para un cliente.",
    metaDescription:
      "Aprendé qué es una hora facturable, cómo calcular tu tarifa efectiva con ejemplos reales y cómo armar el reporte de horas para tu cliente.",
    date: "11 de diciembre de 2026",
    dateISO: "2026-12-11",
    tag: "Guías",
    readingMinutes: 8,
    keywords: [
      "horas facturables",
      "qué son las horas facturables",
      "cómo calcular horas facturables",
      "reporte de horas para cliente",
      "tarifa efectiva por hora",
      "horas no facturables",
    ],
    related: [
      "control-de-horas-trabajadas",
      "cobrar-por-hora-o-por-proyecto",
      "invoice-para-clientes-del-exterior",
    ],
    faqs: [
      {
        q: "¿Qué son las horas facturables?",
        a: "Son las horas de trabajo que le cobrás a un cliente. Las horas no facturables son las de tu propio negocio: buscar clientes, cotizar, administrar, aprender una herramienta, facturar y cobrar. Las dos se registran. Solo las facturables se multiplican por la tarifa.",
      },
      {
        q: "¿Cómo se calculan las horas facturables?",
        a: "Sumá solo las horas del período que le vas a cobrar a un cliente. Pasá los minutos a decimal dividiéndolos por 60: 7:45 son 7,75, no 7,45. Multiplicá ese decimal por la tarifa de ese cliente. Las horas de administración y de venta no entran en la suma.",
      },
      {
        q: "¿Qué diferencia hay entre horas trabajadas y horas facturables?",
        a: "Las horas trabajadas son todo lo que laburaste: salida menos entrada, menos descansos. Las facturables son el recorte que tiene un cliente que las paga. En el ejemplo de esta guía hay 25:00 trabajadas y 20:45 facturables. Las 4:15 restantes no se le cobran a nadie.",
      },
      {
        q: "¿Cómo se calcula la tarifa efectiva por hora?",
        a: "Dividí lo facturado en el período por todas las horas trabajadas, no solo por las facturables. En el ejemplo, USD 912,50 en 25 horas dan USD 36,50 de tarifa efectiva, aunque los clientes vean USD 40 y USD 50. La efectiva no se manda en el reporte: sirve para ver qué rindió el tiempo.",
      },
      {
        q: "¿Qué lleva un reporte de horas para el cliente?",
        a: "El período, y solo las líneas de ese cliente: fecha, descripción, horas e importe de cada una, más el total de horas, la tarifa y el importe. No incluye otros clientes ni el trabajo interno. Ese importe tiene que ser el mismo del invoice.",
      },
    ],
  },
  {
    slug: "toggl-2-en-espanol",
    title: "Toggl 2.0 en español: qué cambió y cuánto sale",
    // Title exacto: `metaTitle` es absolute y no pasa por la plantilla.
    metaTitle: "Toggl 2.0 en español: precios, cambios y alternativa | Registruti",
    description:
      "Qué es Toggl 2.0, qué pasó con Toggl Track, si la interfaz está en español y cuánto salen los planes según el sitio oficial de Toggl.",
    metaDescription:
      "Qué cambió en Toggl 2.0, si tiene interfaz en español, cuánto salen los planes hoy y qué alternativa en español existe para freelancers.",
    date: "11 de diciembre de 2026",
    dateISO: "2026-12-11",
    tag: "Comparativas",
    readingMinutes: 9,
    keywords: [
      "Toggl 2.0 en español",
      "Toggl Track vs Toggl 2.0",
      "qué pasó con Toggl Track",
      "Toggl 2.0 precio",
      "Toggl Focus",
    ],
    related: [
      "mejores-alternativas-toggl-track",
      "mejores-time-trackers-freelancers",
      "control-de-horas-trabajadas",
    ],
    faqs: [
      {
        q: "¿Qué es Toggl 2.0?",
        a: "Es el nombre que Toggl usó durante unos meses para el producto que antes llamaba Toggl Focus. En septiembre de 2026 pasó a ser el producto principal y quedó llamado Toggl. Quien se registra ahora entra a esa experiencia. En algunas pantallas sigue diciendo Toggl 2.0: la documentación dice que es el mismo producto.",
      },
      {
        q: "¿Qué pasó con Toggl Track?",
        a: "Sigue disponible. Toggl dice que no hay migración obligatoria ni fecha de cierre, y que quien ya tiene cuenta puede seguir usándolo en la web, el escritorio y el celular. La página que compara los dos productos dice que Toggl Plan también sigue disponible.",
      },
      {
        q: "¿Toggl 2.0 está en español?",
        a: "La documentación del perfil dice que Toggl 2.0 se muestra en el idioma que elijas, y que al 11 de diciembre de 2026 soporta alemán, inglés, español, estonio, francés, italiano, japonés, portugués de Brasil, esloveno, filipino y chino. Toggl Track es otra cosa: su artículo de ayuda, actualizado el 24 de julio de 2026, dice que la web de Track está solo en inglés y que las apps móviles soportan inglés, japonés, portugués de Brasil y francés.",
      },
      {
        q: "¿Cuánto sale Toggl 2.0?",
        a: "En toggl.com/pricing, el 11 de diciembre de 2026: Free, USD 0, hasta 3 usuarios. Starter, USD 9 por usuario por mes con pago anual, o USD 12 mes a mes. Premium, USD 16 por usuario por mes con pago anual, o USD 24 mes a mes. Enterprise no publica un precio. Time Off Management sale USD 2 por usuario por mes (USD 24 al año) y Capacity Management USD 6 por usuario por mes (USD 60 al año; en la vista anual de la página de precios figura USD 5 por mes).",
      },
      {
        q: "¿El plan gratis incluye tarifas facturables?",
        a: "No. La documentación de planes pone las billable rates en Starter y en los planes superiores. Crear, finalizar y descargar un invoice, con el importe cargado a mano, sí está en Free. Las tarifas guardadas y sacar el pie “Made with Toggl” arrancan en Starter.",
      },
    ],
  },
  {
    slug: "invoice-para-clientes-del-exterior",
    title: "Cómo hacer un invoice para clientes del exterior",
    // Con la plantilla "| Registruti" da 61 caracteres y el final se corta.
    metaTitle: "Cómo hacer un invoice para el exterior | Registruti",
    description:
      "Qué datos lleva un invoice para un cliente del exterior, en qué se diferencia de la factura C y de la E, y cómo indicar cómo te pagan.",
    date: "10 de diciembre de 2026",
    dateISO: "2026-12-10",
    updatedISO: "2026-12-14",
    tag: "Facturación",
    readingMinutes: 8,
    // El término "factura E" lo trabaja la guía de ARCA. Acá la intención es
    // el documento comercial: el que el cliente del exterior aprueba y paga.
    keywords: [
      "invoice para clientes del exterior",
      "cómo hacer un invoice",
      "invoice vs factura",
      "invoice freelance",
      "cómo cobrar a un cliente del exterior",
      "invoice en dólares freelance",
    ],
    related: [
      "preguntas-facturar-cliente-extranjero",
      "factura-e-servicios-al-exterior",
      "monotributo-y-cobrar-del-exterior",
    ],
    faqs: [
      {
        q: "¿Un invoice reemplaza la factura de ARCA?",
        a: "No. El invoice es el documento comercial: horas, tarifa, total y cómo pagarte. No lleva CAE. La factura electrónica la seguís emitiendo en ARCA por el mismo total. En el monotributo es factura C si el cliente está en Argentina y factura E si el servicio se usa en el exterior.",
      },
      {
        q: "¿Qué diferencia hay entre un invoice, una factura C y una factura E?",
        a: "El invoice lo armás vos para que el cliente apruebe el pago. La factura C y la factura E las emite ARCA y son el comprobante fiscal. La C es para una venta local de un monotributista. La E es para una exportación de servicios. Los tres, cuando corresponden juntos, tienen que mostrar el mismo total.",
      },
      {
        q: "¿En qué moneda hago el invoice si el cliente está en el exterior?",
        a: "En la moneda que pactaron. Si el acuerdo es en dólares, el invoice va en dólares. No lo conviertas a pesos por tu cuenta: esa conversión la hace ARCA al emitir la factura E, con la cotización que carga el sistema.",
      },
      {
        q: "¿Qué pongo en el invoice para que me paguen?",
        a: "Los datos que tu banco o la plataforma te pide que le pases al cliente: titular y cuenta si es una transferencia, o el mail o el usuario si cobrás por PayPal o Wise. Un alias de una cuenta en pesos de Argentina no le alcanza a un cliente de afuera. La comisión de la plataforma no se resta del total.",
      },
      {
        q: "¿El invoice tiene que llevar el ID impositivo del cliente?",
        a: "El invoice de Registruti tiene nombre, contacto y mail del cliente. El domicilio y el ID impositivo (VAT, EIN, RFC, NIF) no son un campo de ese formulario. En la factura E, ARCA no exige el ID impositivo siempre: para el sistema alcanza con el país. Conviene incluirlo igual, para que tu cliente pueda usar el comprobante en su contabilidad. Si también lo quiere junto con el invoice, va en el mail con el PDF o el link. No hay un campo de notas, y una línea de horas extra cambiaría el total.",
      },
    ],
  },
  {
    slug: "monotributo-y-cobrar-del-exterior",
    title: "Monotributo y cobrar del exterior",
    description:
      "Si cobrás del exterior en el monotributo: factura E y no C, el equivalente en pesos que entra en los topes, y qué no hace falta inscribir.",
    date: "10 de diciembre de 2026",
    dateISO: "2026-12-10",
    tag: "Facturación",
    readingMinutes: 7,
    // "Factura E" y el paso a paso en ARCA son de la otra guía. Acá la
    // pregunta es el régimen: si el cobro de afuera entra en el monotributo
    // y contra qué tope.
    keywords: [
      "monotributo cobrar del exterior",
      "exportar servicios monotributo",
      "ingresos del exterior monotributo",
      "monotributo exportación de servicios",
      "tope monotributo exportación",
      "clientes del exterior monotributo",
    ],
    related: [
      "factura-e-servicios-al-exterior",
      "invoice-para-clientes-del-exterior",
      "factura-c",
    ],
    faqs: [
      {
        q: "¿Un monotributista puede cobrar del exterior?",
        a: "Sí. ARCA dice que los monotributistas pueden exportar servicios sin superar los límites de facturación de la categoría máxima de su actividad. No hace falta pasarse de régimen para facturar esa exportación, y no tienen obligación de inscribirse en el Registro de exportadores.",
      },
      {
        q: "¿Los dólares del exterior suman para el monotributo?",
        a: "Suma el equivalente en pesos que queda en la factura E, no el monto en dólares. Los topes de facturación están publicados en pesos. Por eso un mes igual en dólares puede acercarte al tope cuando se mueve la cotización.",
      },
      {
        q: "¿Le hago factura C o factura E a un cliente del exterior?",
        a: "Factura E, si el servicio se utiliza en el exterior. ARCA indica que el monotributista emite comprobantes tipo C, excepto en una exportación, que corresponde tipo E. Un cliente argentino que paga en dólares no es exportación: eso sigue siendo factura C.",
      },
      {
        q: "¿Tengo que inscribirme en el Registro de exportadores?",
        a: "No. En la página de exportación de servicios del monotributo, ARCA dice que el monotributista no tiene obligación de inscribirse en el Registro de exportadores.",
      },
      {
        q: "¿Qué cotización uso para pasar la factura del exterior a pesos?",
        a: "La que carga ARCA al emitir, no una que calcules vos. La página de monotributo habla del tipo de cambio comprador del Banco Nación del día anterior, y la de comprobantes de exportación habla del tipo de cambio vendedor divisa del cierre del día hábil anterior. No elijas entre las dos a mano: el equivalente en pesos que queda en la factura es el que se compara con los topes.",
      },
    ],
  },
  {
    slug: "cobrar-por-hora-o-por-proyecto",
    title: "¿Cobrar por hora o por proyecto? Cómo decidir y cotizar cada uno",
    // El título completo con marca da 77 caracteres y se corta en Google.
    metaTitle: "¿Cobrar por hora o por proyecto? Cómo decidir | Registruti",
    description:
      "Cuándo conviene cobrar por hora, por proyecto o con un retainer mensual, y cómo cotizar un proyecto desde tu tarifa por hora sin regalar horas ni alcance.",
    date: "4 de septiembre de 2026",
    dateISO: "2026-09-04",
    updatedISO: "2026-12-11",
    tag: "Guías",
    readingMinutes: 8,
    // Segunda pieza del cluster de tarifa: /cuanto-cobrar-por-hora responde
    // "cuánto cobrar por hora" y este post, la pregunta que viene justo
    // después. Se linkean entre sí y los dos terminan en el producto.
    keywords: [
      "cobrar por hora o por proyecto",
      "precio por proyecto freelance",
      "cómo cotizar un proyecto freelance",
      "presupuesto freelance",
      "tarifa por proyecto",
      "retainer mensual freelance",
    ],
    related: ["horas-facturables", "control-de-horas-trabajadas", "invoice-para-clientes-del-exterior"],
  },
  {
    slug: "mejores-alternativas-toggl-track",
    title: "Las 6 mejores alternativas a Toggl Track (comparativa 2026)",
    metaTitle: "Las 6 mejores alternativas a Toggl Track (comparativa 2026)",
    description:
      "Comparamos 6 alternativas a Toggl Track con precios reales, idioma y facturación incluida, en una tabla para elegir rápido.",
    date: "22 de julio de 2026",
    dateISO: "2026-07-22",
    updatedISO: "2026-12-27",
    tag: "Comparativas",
    readingMinutes: 9,
    // Intención de listicle/comparativa (plural). El término comercial en
    // singular —"alternativa a Toggl Track", "Toggl Track en español"— lo
    // trabaja /alternativa-toggl-track: si las dos páginas apuntan a lo mismo,
    // Google elige una y suprime la otra, y la que convierte es aquella.
    keywords: [
      "mejores alternativas a Toggl Track",
      "alternativas a Toggl Track 2026",
      "apps como Toggl",
      "Toggl vs Clockify",
      "comparativa de time trackers",
      "time tracking para freelancers",
    ],
    related: ["toggl-2-en-espanol", "mejores-time-trackers-freelancers", "control-de-horas-trabajadas"],
  },
  {
    slug: "mejores-time-trackers-freelancers",
    title: "Los mejores time trackers para freelancers en 2026",
    // Title exacto: `metaTitle` es absolute y no pasa por la plantilla.
    metaTitle: "Mejores time trackers para freelancers en español | Registruti",
    description:
      "¿Qué time tracker te conviene si sos freelancer? Los comparamos según lo que necesitás: facturar tus horas, cronómetro automático, precio real y español.",
    metaDescription:
      "Comparativa de time trackers para freelancers: cuáles están en español, cuánto salen hoy y cuáles sirven para registrar horas y facturar.",
    date: "22 de julio de 2026",
    dateISO: "2026-07-22",
    updatedISO: "2026-12-27",
    tag: "Comparativas",
    readingMinutes: 8,
    keywords: [
      "mejores time trackers",
      "time tracker gratis",
      "time tracker en español",
      "app para registrar horas de trabajo",
      "control de horas freelance",
      "software de time tracking",
    ],
    related: ["toggl-2-en-espanol", "mejores-alternativas-toggl-track", "control-de-horas-trabajadas"],
  },
  {
    slug: "control-de-horas-trabajadas",
    title: "Control de horas trabajadas: guía y planilla gratis",
    metaTitle: "Control de horas trabajadas: guía y planilla gratis",
    description:
      "Cómo llevar el registro de horas trabajadas por cliente sin que se escape nada, con una planilla gratis para descargar y cuándo conviene pasar a una app.",
    date: "22 de julio de 2026",
    dateISO: "2026-07-22",
    updatedISO: "2026-12-27",
    tag: "Guías",
    readingMinutes: 11,
    // Para "control de horas trabajadas" Google no muestra guías: muestra
    // herramientas (calculadoras, apps, plantillas de Excel). El post compite
    // con lo mismo: planilla para descargar, fórmulas de Excel, calculadora
    // y un ejemplo completo, sin perder el ángulo freelance.
    keywords: [
      "control de horas trabajadas",
      "planilla de horas trabajadas",
      "plantilla excel control de horas trabajadas gratis",
      "cómo calcular las horas trabajadas en excel",
      "registro de horas de trabajo",
      "cómo registrar horas freelance",
      "horas facturables",
      "facturar por hora",
    ],
    related: ["horas-facturables", "cobrar-por-hora-o-por-proyecto", "factura-c"],
    faqs: [
      {
        q: "¿Cómo se calculan las horas trabajadas?",
        a: "Restá la hora de entrada a la hora de salida y descontá los descansos. Si entraste a las 9:00, saliste a las 17:30 y almorzaste 45 minutos, trabajaste 8:30 menos 0:45, es decir 7 horas y 45 minutos. Para facturar, pasá los minutos a decimal dividiéndolos por 60: 7:45 son 7,75 horas, que multiplicadas por la tarifa dan el importe. La calculadora de horas trabajadas de Registruti hace esa cuenta por día y por semana.",
      },
      {
        q: "¿Cómo sumar horas y minutos sin equivocarse?",
        a: "Sumá los minutos por separado y pasá cada 60 a una hora: 2:45 más 1:30 son 3 horas y 75 minutos, o sea 4:15. En Excel o Google Sheets alcanza con sumar las celdas si están en formato de hora y aplicarles el formato [h]:mm, que permite totales mayores a 24 horas. El error más común es escribir 7,45 como si fueran 7 horas y 45 minutos: en decimal, 7,45 son 7 horas y 27 minutos.",
      },
      {
        q: "¿Cómo se calculan las horas trabajadas en Excel?",
        a: "Con tres columnas de hora (entrada, salida y descanso) y una fórmula por fila: =salida-entrada-descanso, con las celdas en formato de hora. Para el total del período usá =SUMA() sobre esa columna con formato [h]:mm. Para convertir el total a horas decimales y multiplicarlo por la tarifa, multiplicá la celda por 24: =total*24*tarifa. La planilla gratis de este artículo ya trae esas fórmulas armadas.",
      },
      {
        q: "¿Cuántas horas facturables tiene un freelance por semana?",
        a: "Entre 20 y 30 para la mayoría de los freelancers a tiempo completo, es decir de 4 a 6 horas facturables por día. El resto de la semana se va en buscar clientes, cotizar, facturar, responder mails y administrar el negocio, que no se le cobra a nadie. Por eso la tarifa por hora se calcula sobre las horas facturables reales y no sobre las 40 de un empleo.",
      },
      {
        q: "¿Qué diferencia hay entre una planilla y una app para controlar horas?",
        a: "La planilla es gratis y alcanza con un solo cliente: anotás, sumás y armás la factura a mano. El límite aparece con el segundo y el tercero: tarifas y monedas distintas, saber qué horas ya facturaste y rehacer la factura cada mes. Una app como Registruti registra las horas por cliente con su tarifa y su moneda, suma sola y genera el invoice en PDF desde esas horas; el plan gratis alcanza para empezar.",
      },
    ],
  },
  {
    slug: "mcp",
    title: "Cómo conectar Registruti a Claude con MCP",
    description:
      "Conectá Registruti a Claude (web, escritorio o celular), Claude Code o Cursor con un clic: pegás la URL del servidor MCP, autorizás con tu cuenta y cargás horas o consultás tus reportes por lenguaje natural.",
    date: "21 de julio de 2026",
    dateISO: "2026-07-21",
    updatedISO: "2026-09-03",
    tag: "Integraciones",
    readingMinutes: 7,
    keywords: [
      "MCP",
      "Model Context Protocol",
      "conector personalizado Claude",
      "Claude Code MCP",
      "conectar Claude a time tracker",
      "cargar horas con inteligencia artificial",
    ],
    related: [
      "control-de-horas-trabajadas",
      "mejores-time-trackers-freelancers",
      "cobrar-por-hora-o-por-proyecto",
    ],
  },
  {
    slug: "factura-c",
    title: "Cómo hacer una Factura C en ARCA, paso a paso (monotributo)",
    metaTitle: "Cómo hacer una Factura C en ARCA, paso a paso (monotributo)",
    description:
      "Cómo emitir la Factura C en Comprobantes en línea de ARCA: punto de venta, receptor, período y detalle de horas, más los errores comunes.",
    date: "24 de octubre de 2026",
    dateISO: "2026-10-24",
    updatedISO: "2026-12-14",
    tag: "Facturación",
    readingMinutes: 9,
    // "Factura C" tiene 5.200 búsquedas por mes en Argentina y la hace el
    // freelance en el momento de cobrar, que es cuando necesita saber cuántas
    // horas trabajó. "Monotributo" (98.000) no: quien lo busca quiere entrar a
    // ARCA, no leer un blog.
    keywords: [
      "factura C",
      "cómo hacer una factura C",
      "factura C monotributo",
      "factura C ARCA",
      "comprobantes en línea factura C",
      "factura C por servicios",
      "qué es la factura C",
      "punto de venta ARCA",
    ],
    related: [
      "factura-e-servicios-al-exterior",
      "invoice-para-clientes-del-exterior",
      "monotributo-y-cobrar-del-exterior",
    ],
    faqs: [
      {
        q: "¿Qué es la factura C?",
        a: "Es el comprobante que emiten los monotributistas y los sujetos exentos de IVA por sus ventas y servicios. No discrimina IVA (el precio es el total que paga el cliente), se emite de forma electrónica desde Comprobantes en línea de ARCA y cada una recibe un CAE que la valida. Sirve para cualquier tipo de receptor: empresas responsables inscriptas, otros monotributistas o consumidores finales.",
      },
      {
        q: "¿Puedo hacerle una factura C a una empresa responsable inscripta?",
        a: "Sí. El monotributista emite factura C a todos sus clientes, sea cual sea su condición frente al IVA. Al cargar el receptor elegís “IVA Responsable Inscripto” y su CUIT. La empresa la registra como gasto; lo que no puede hacer es computar crédito fiscal de IVA, porque la factura C no lo discrimina.",
      },
      {
        q: "¿Cómo anulo una factura C ya emitida?",
        a: "Una factura con CAE no se edita ni se borra. Se anula emitiendo una Nota de crédito C por el mismo importe, asociada a esa factura, desde Generar comprobantes. Después emitís la factura correcta.",
      },
      {
        q: "¿Qué pongo en el detalle cuando facturo horas de trabajo?",
        a: "Una descripción que diga el servicio y el período, por ejemplo “Servicios de diseño UX, octubre 2026”. Podés cargar una sola línea con el total o usar las horas como cantidad (18,75) con unidad “horas” y tu tarifa como precio unitario, así la factura dice exactamente lo mismo que el detalle de horas que le mandaste al cliente.",
      },
      {
        q: "¿Cuándo tengo que emitir la factura C por un servicio?",
        a: "Como regla general, la factura por servicios se emite hasta la fecha de vencimiento fijada para el pago o hasta el día en que cobrás, lo que ocurra primero. En la práctica, la mayoría de los freelancers factura al cerrar el mes, con el período completo. Confirmá los plazos vigentes con tu contador.",
      },
      {
        q: "¿La factura C reemplaza el detalle de horas que le mando al cliente?",
        a: "No, son documentos distintos con el mismo total. La factura C es el comprobante fiscal con CAE. El detalle de horas o invoice es el documento comercial con qué hiciste, qué día y cuánto sale, para que el cliente lo revise y apruebe. Registruti genera ese invoice en PDF desde las horas cargadas; la factura C la hacés en ARCA con ese total.",
      },
    ],
  },
  {
    slug: "factura-e-servicios-al-exterior",
    title: "Cómo hacer una Factura E en ARCA (exportación de servicios)",
    metaTitle: "Cómo hacer una Factura E en ARCA (exportación de servicios)",
    description:
      "Cómo emitir la factura E de exportación de servicios en ARCA: datos del cliente del exterior, ID impositivo, moneda y cotización. Monotributo e inscriptos.",
    date: "24 de octubre de 2026",
    dateISO: "2026-10-24",
    updatedISO: "2026-12-14",
    tag: "Facturación",
    readingMinutes: 8,
    // "Factura E" tiene 1.000 búsquedas por mes en Argentina: el freelance que
    // cobra en dólares a un cliente de afuera, en el momento de cobrar.
    keywords: [
      "factura E",
      "factura de exportación de servicios",
      "factura E monotributo",
      "cómo hacer una factura E",
      "exportación de servicios ARCA",
      "facturar al exterior freelance",
      "factura E en dólares",
      "cobrar del exterior freelance",
    ],
    related: [
      "preguntas-facturar-cliente-extranjero",
      "invoice-para-clientes-del-exterior",
      "monotributo-y-cobrar-del-exterior",
    ],
    faqs: [
      {
        q: "¿Qué es la factura E?",
        a: "Es el comprobante de exportación. Se usa cuando le prestás un servicio (o le vendés un bien) a un cliente del exterior, y en el caso de los servicios, cuando el servicio se utiliza efectivamente afuera. Se emite desde Comprobantes en línea de ARCA, en la moneda pactada y sin IVA, y recibe un CAE como cualquier factura electrónica.",
      },
      {
        q: "¿Un monotributista puede emitir factura E?",
        a: "Sí. Los monotributistas pueden exportar servicios y facturarlos con factura E desde Comprobantes en línea, igual que una factura C. El equivalente en pesos de cada factura, a la cotización oficial de la fecha de emisión, suma al total anual que define la categoría del monotributo.",
      },
      {
        q: "¿La factura E lleva IVA?",
        a: "No. La exportación de servicios no genera IVA en la factura, ni para monotributistas ni para responsables inscriptos. Para los inscriptos hay reglas propias sobre el crédito fiscal y sobre ingresos brutos que conviene revisar con el contador.",
      },
      {
        q: "¿En qué moneda se emite la factura E?",
        a: "En la que pactaste con el cliente: dólar, euro u otra. Al elegirla, ARCA toma la cotización oficial del día hábil anterior y calcula el equivalente en pesos, que queda registrado en el comprobante. El importe se escribe en la moneda extranjera, no en pesos.",
      },
      {
        q: "¿Mi cliente está en el exterior pero el servicio se usa en Argentina: es factura E?",
        a: "En general, no. Para que haya exportación de servicios, el servicio tiene que utilizarse o explotarse efectivamente en el exterior. Si una empresa extranjera te contrata para atender su operación en Argentina, el tratamiento es distinto y conviene definirlo con tu contador antes de facturar.",
      },
      {
        q: "¿Cómo corrijo una factura E con un error?",
        a: "Igual que cualquier factura electrónica: no se edita. Emitís una Nota de crédito E por el mismo importe, asociada a la factura equivocada, y después la factura E correcta.",
      },
      {
        q: "¿Qué es el ID impositivo en la factura E?",
        a: "Es la identificación tributaria de tu cliente en su país: VAT, EIN, RFC, NIF o el equivalente. No es la CUIT genérica que ARCA asigna al elegir el país. ARCA no lo exige siempre (para el sistema alcanza con el país), pero conviene incluirlo para que tu cliente pueda usar el comprobante en su contabilidad.",
      },
    ],
  },
];

export function getPost(slug: string): BlogPost | undefined {
  return POSTS.find((p) => p.slug === slug);
}

/**
 * Los posts relacionados de `post`, resueltos y en su orden. Si un slug no
 * existe (todavía), se saltea en vez de romper la página; si la lista queda
 * corta, se completa con los demás posts.
 */
export function getRelatedPosts(post: BlogPost, count = 3): BlogPost[] {
  const chosen = post.related
    .map((slug) => getPost(slug))
    .filter((p): p is BlogPost => Boolean(p) && p!.slug !== post.slug);
  for (const candidate of POSTS) {
    if (chosen.length >= count) break;
    if (candidate.slug !== post.slug && !chosen.includes(candidate)) chosen.push(candidate);
  }
  return chosen.slice(0, count);
}

/** "2026-09-04" → "4 de septiembre de 2026". Mediodía UTC para que no retroceda un día. */
export function formatDateES(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
