import Link from "next/link";
import SumaTusHoras from "@/components/blog/SumaTusHoras";

/**
 * Cuerpo de "Cómo hacer un invoice para clientes del exterior".
 * Se renderiza dentro de un contenedor `.article`.
 *
 * No repite el paso a paso de la factura E ni el de la C: esas guías ya
 * cubren ARCA. Esta es el documento comercial (el que el cliente del
 * exterior usa para aprobar y pagar) y cómo se relaciona con los dos
 * comprobantes. Los campos describen el invoice que arma Registruti, no un
 * modelo legal inventado.
 */
export default function InvoiceExteriorArticle() {
  return (
    <>
      <p>
        <strong>Un invoice</strong> es el documento comercial que le mandás a un cliente para que
        vea qué hizo, cuánto sale y cómo pagarte. No es una factura de ARCA: no lleva CAE y no
        reemplaza el comprobante fiscal. Si estás en el monotributo y el cliente está en Argentina,
        el comprobante es una <Link href="/blog/factura-c">factura C</Link>. Si el servicio se usa
        en el exterior, es una{" "}
        <Link href="/blog/factura-e-servicios-al-exterior">factura E</Link>, también para un
        responsable inscripto. El invoice y la factura dicen el mismo total; cumplen trabajos
        distintos.
      </p>
      <p>
        Esta guía es para la primera vez que le cobrás a alguien de afuera: qué datos tiene que
        tener el invoice, en qué moneda y en qué idioma, cómo indicarle el pago, y en qué momento
        entra la factura. Si estás en el monotributo y la duda es si ese cobro entra en tu
        categoría, la guía es{" "}
        <Link href="/blog/monotributo-y-cobrar-del-exterior">monotributo y cobrar del exterior</Link>.
        Las preguntas cortas de esa búsqueda están juntas en{" "}
        <Link href="/blog/preguntas-facturar-cliente-extranjero">
          cómo facturarle a un cliente extranjero
        </Link>
        .
      </p>

      <SumaTusHoras
        intro="El total del invoice sale de las horas del período por la tarifa del cliente, en la moneda que pactaron. Si esa cuenta no está cerrada, el invoice y la factura van a decir números distintos."
      />

      <h2 id="tres-documentos">Invoice, factura C y factura E</h2>
      <ul>
        <li>
          <strong>Invoice.</strong> Lo armás vos, a partir de las horas. Lo lee el cliente (o su
          área de pagos) para aprobar el monto. No es un comprobante fiscal.
        </li>
        <li>
          <strong>Factura C.</strong> La emite ARCA cuando el cliente está en Argentina, también si
          te paga en dólares. Es el comprobante del monotributista para una venta local.
        </li>
        <li>
          <strong>Factura E.</strong> La emite ARCA cuando hay exportación de servicios: el cliente
          está en el exterior y el servicio se utiliza ahí. El paso a paso de las pantallas está en
          esa guía; acá no se repite.
        </li>
      </ul>
      <p>
        Lo habitual es mandar los dos. El invoice para que aprueben y paguen. La factura, con el
        mismo período, la misma moneda y el mismo total, es la que registrás en ARCA.
      </p>

      <h2 id="datos">Qué datos tiene que tener</h2>
      <p>
        Un cliente del exterior no conoce tu punto de venta ni tu CAE. Necesita reconocer el
        documento, el trabajo y el monto. En el invoice que arma{" "}
        <Link href="/">Registruti</Link> a partir de las horas cargadas, eso queda así:
      </p>
      <ul>
        <li>
          <strong>Número, fecha de emisión, período y vencimiento.</strong> El período tiene que
          ser el de las horas (por ejemplo, del 1 al 30 de septiembre), no “este mes” escrito a
          mano.
        </li>
        <li>
          <strong>Quién factura.</strong> Tu nombre o el de tu actividad, tu identificación fiscal,
          un mail y una dirección. Son los datos de tu perfil, no los de ARCA reescritos.
        </li>
        <li>
          <strong>A quién.</strong> Nombre del cliente, persona de contacto y mail.
        </li>
        <li>
          <strong>El detalle.</strong> Una línea por día de trabajo: qué hiciste, la fecha, las
          horas y el importe de esa línea. Abajo, horas totales, tarifa por hora y total, en la
          moneda del cliente.
        </li>
        <li>
          <strong>Cómo pagar.</strong> Un texto libre al pie. Ahí van los datos que tu cliente
          necesita para transferirte.
        </li>
      </ul>
      <p>
        El domicilio y el ID impositivo del cliente (VAT, EIN, RFC, NIF) no son un campo del
        invoice: el formulario arma el documento con el nombre, el contacto y el mail del cliente,
        y no hay dónde cargar una nota. En la factura E, ARCA no exige el ID impositivo siempre:
        para el sistema alcanza con el país, pero conviene cargarlo para que tu cliente pueda usar
        el comprobante en su contabilidad. Si el área de pagos también
        los quiere junto con el documento comercial, ponelos en el mail con el que mandás el PDF o
        el link. No agregues una línea de horas para eso: cambiaría el total.
      </p>
      <p>
        El pie del documento dice que es un detalle de horas y monto a cobrar, no un comprobante
        fiscal. Conviene que eso quede: evita que alguien lo archive como si fuera la factura de
        ARCA. <Link href="/invoice-de-ejemplo">Así se ve uno</Link>, con un cliente de ejemplo en
        dólares.
      </p>

      <h2 id="moneda-idioma">Moneda e idioma</h2>
      <p>
        La moneda del invoice es la que pactaron. Si el acuerdo es en dólares, el invoice va en
        dólares: no lo conviertas a pesos con una cotización que buscaste vos. La conversión a
        pesos, para el monotributo, la hace ARCA al emitir la factura E, con la cotización que
        carga el sistema. Mezclar las dos cuentas es el error que desalinea el total.
      </p>
      <p>
        La tarifa de ese cliente se fija en el mercado de ese cliente, no convirtiendo tu tarifa
        local. En la{" "}
        <Link href="/cuanto-cobrar-por-hora">calculadora de cuánto cobrar por hora</Link> esa cuenta
        está aparte de la tarifa en pesos.
      </p>
      <p>
        El idioma es el de quien aprueba el pago. Si ese equipo lee en inglés, escribí en inglés la
        descripción de cada hora: el invoice la copia tal cual. “Wireframes de la home” no le sirve
        a alguien que tiene que justificar el gasto en otro país. “Home wireframes” sí.
      </p>

      <h2 id="como-te-pagan">Cómo indicar el pago</h2>
      <p>
        El bloque de datos de pago es el instructivo para el área de pagos. Copiá lo que tu banco o
        la plataforma te pide que le pases al cliente: titular y cuenta si es una transferencia, o
        el mail o el usuario si cobrás por PayPal o Wise. Un alias de una cuenta en pesos de
        Argentina no le alcanza a un cliente de afuera para mandarte el dinero.
      </p>
      <p>
        Pedile a tu banco o a la plataforma la lista exacta de datos antes de cerrar el invoice. No
        completes de memoria un código que no te hayan dado: un dato de más o de menos es un pago
        trabado, no un problema de facturación.
      </p>
      <p>
        La comisión de la plataforma es un gasto tuyo. No la restes del total. Si la restás, el
        invoice y la factura E dejan de coincidir, y el cliente aprueba un número que no es el del
        servicio.
      </p>
      <p>
        Qué podés hacer con la moneda extranjera una vez que llega depende de tu banco y de la
        norma cambiaria vigente. Eso cambia seguido: no está en esta guía. Confirmalo con tu
        contador y con el banco antes de prometerle a nadie un circuito de cobro.
      </p>

      <h2 id="mismo-total">El mismo total en la factura</h2>
      <p>
        Horas del período por la tarifa, en la moneda pactada. Ese número es el del invoice y el de
        la factura. Si redondeás a bloques de 15 minutos, redondeá antes de los dos documentos, no
        en uno solo. La{" "}
        <Link href="/calculadora-de-horas-trabajadas">calculadora de horas trabajadas</Link> pasa el
        total a decimal para esa multiplicación; el error típico es tratar 7:45 como 7,45.
      </p>
      <ol>
        <li>Cerrá las horas del período y generá el invoice.</li>
        <li>Mandáselo al cliente con los datos de pago. Muchos pagan contra ese documento.</li>
        <li>
          Emití la factura por el mismo total. En el monotributo es C si el cliente está en
          Argentina y E si el servicio se usa afuera. El paso a paso de la E está en{" "}
          <Link href="/blog/factura-e-servicios-al-exterior">esa guía</Link>.
        </li>
      </ol>
      <p>
        En Registruti el invoice se genera eligiendo cliente y período: una línea por día, la
        tarifa, el total y tus datos de pago, más un link público para que el cliente lo abra sin
        crear cuenta. La factura de ARCA la seguís haciendo vos, con ese total. El plan gratis
        alcanza para emitir los primeros.
      </p>

      <h2 id="errores">Errores comunes</h2>
      <ul>
        <li>
          <strong>Mandar solo el invoice.</strong> Tu cliente puede pagarte igual. Vos, en
          Argentina, seguís necesitando el comprobante que corresponde.
        </li>
        <li>
          <strong>Mandar solo la factura E.</strong> Al área de pagos de afuera le falta el detalle
          de horas y, casi siempre, una instrucción de pago que pueda ejecutar.
        </li>
        <li>
          <strong>Factura C porque “me pagan en dólares”.</strong> En el monotributo, dólares de un
          cliente argentino es venta local (factura C). Dólares de un cliente cuyo servicio se usa
          afuera es factura E.
        </li>
        <li>
          <strong>Dos totales.</strong> Uno en el invoice, otro en la factura, por un redondeo o
          por haber restado la comisión. Tiene que ser el mismo número.
        </li>
        <li>
          <strong>Invoice en pesos con un acuerdo en dólares.</strong> El cliente aprobó dólares.
          La conversión a pesos es de la factura E, no del invoice.
        </li>
      </ul>

      <p>
        <em>
          Esta guía describe el invoice como documento comercial y su relación con la factura C y
          la E, vigente a diciembre de 2026. No describe pantallas de ARCA ni normas cambiarias:
          las primeras están en la guía de factura E, y las segundas hay que confirmarlas con tu
          contador y tu banco.
        </em>
      </p>
    </>
  );
}
