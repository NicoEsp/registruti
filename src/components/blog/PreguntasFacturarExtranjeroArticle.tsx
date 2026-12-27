import Link from "next/link";
import SumaTusHoras from "@/components/blog/SumaTusHoras";

/**
 * Preguntas literales de quien busca cómo facturarle a un cliente del
 * exterior. Las respuestas son cortas a propósito: el detalle impositivo
 * vive en las guías enlazadas y no se reescribe acá.
 *
 * Los títulos de cada respuesta copian la búsqueda, o la pregunta de la FAQ
 * de la home cuando la pregunta ya estaba redactada así. No agregues datos
 * legales ni números que no estén en esas guías o en el producto.
 */
export default function PreguntasFacturarExtranjeroArticle() {
  return (
    <>
      <p>
        Estas son las preguntas con las que llega alguien que tiene que cobrarle a un cliente de
        afuera. Cada respuesta es corta. El paso a paso de ARCA, el monotributo y el armado del
        invoice están en las guías enlazadas: acá no se repiten.
      </p>

      <SumaTusHoras intro="El primer invoice sale de las horas que ya cargaste: elegís el cliente y el período, y el PDF y el link público se arman solos. Gratis, sin tarjeta, hasta 3 clientes activos e invoices ilimitados." />

      <h2 id="facturo-y-cobro">
        ¿cómo le facturo a un cliente extranjero y cobro en tiempo y forma?
      </h2>
      <p>
        Le mandás un <Link href="/blog/invoice-para-clientes-del-exterior">invoice</Link> con el
        detalle de horas, tu tarifa y cómo pagarte, y aparte emitís la factura fiscal que
        corresponda en ARCA (
        <Link href="/blog/factura-e-servicios-al-exterior">factura E</Link> si el servicio se usa en
        el exterior). En Registruti elegís cliente y período, y el invoice se arma solo con las
        horas que cargaste, en PDF y con{" "}
        <Link href="/invoice-de-ejemplo">link público</Link>.
      </p>

      <h2 id="monotributista">¿cómo cobro del exterior siendo monotributista?</h2>
      <p>
        Podés. El monotributista emite factura E cuando el servicio se usa en el exterior. El
        detalle está en{" "}
        <Link href="/blog/monotributo-y-cobrar-del-exterior">
          monotributo y cobrar del exterior
        </Link>
        .
      </p>

      <h2 id="datos-de-cobro">
        ¿qué datos necesita un cliente del exterior para pagarme como contratista?
      </h2>
      <p>
        Los datos de cobro que use tu banco o plataforma: titular y cuenta para transferencia, o tu
        mail o usuario de PayPal o Wise. En Registruti cargás tus medios de cobro en Ajustes y salen
        al pie del invoice, en el PDF y en el link público.
      </p>

      <h2 id="como-hacer-factura">como hacer una factura para un cliente extranjero</h2>
      <p>
        El documento comercial es un{" "}
        <Link href="/blog/invoice-para-clientes-del-exterior">invoice</Link>: tus datos, los del
        cliente, período, horas, tarifa, total, moneda y datos de pago. El comprobante fiscal es la{" "}
        <Link href="/blog/factura-e-servicios-al-exterior">factura E</Link> de ARCA, si el servicio
        se usa en el exterior. Van los dos con el mismo total.
      </p>

      <h2 id="generador-gratis">
        ¿cuál es el mejor generador de facturas gratis para freelancers que les facturan a clientes
        del exterior?
      </h2>
      <p>
        Depende de qué necesites. Si querés que el invoice salga de tus horas, Registruti lo hace
        gratis: sin vencimiento ni tarjeta, hasta 3 clientes activos e invoices ilimitados, con tarifa y
        moneda por cliente (13 monedas, entre ellas USD). No emite factura fiscal.{" "}
        <Link href="/invoice-de-ejemplo">Mirá un invoice de ejemplo</Link>.
      </p>

      <h2 id="validez-fiscal">¿El invoice de Registruti es una factura con validez fiscal?</h2>
      <p>
        No. Es un documento comercial con el detalle de horas, la tarifa, el monto y tus datos de
        pago. La factura electrónica de ARCA, DGI, SII o SAT la seguís emitiendo aparte. En
        Argentina, el comprobante es la{" "}
        <Link href="/blog/factura-e-servicios-al-exterior">factura E</Link> si el servicio se usa en
        el exterior. Si el cliente está en el país, el monotributista emite{" "}
        <Link href="/blog/factura-c">factura C</Link>; si estás en otro régimen, el comprobante que
        te corresponda (A o B si sos responsable inscripto).
      </p>

      <h2 id="link-publico">¿Mi cliente puede ver las horas que le facturo?</h2>
      <p>
        Sí, sin crear cuenta, con el link público del invoice.{" "}
        <Link href="/invoice-de-ejemplo">Así se ve</Link>.
      </p>

      <h2 id="por-horas">como facturar por horas a un cliente</h2>
      <p>
        Registrás las horas de cada día por cliente con una descripción corta. Al cerrar el período,
        las horas se multiplican por la tarifa y armás el{" "}
        <Link href="/blog/invoice-para-clientes-del-exterior">invoice</Link>. Registruti hace la
        cuenta y numera los invoices.
      </p>

      <h2 id="pesos-y-dolares">¿Puedo facturar en pesos y en dólares a la vez?</h2>
      <p>
        Sí. Cada cliente tiene su tarifa y su moneda: ARS, USD, EUR, GBP, UYU, BRL, CLP, COP, MXN,
        PEN, PYG, BOB y VES. La tarifa de cada uno la podés estimar en la{" "}
        <Link href="/cuanto-cobrar-por-hora">calculadora de cuánto cobrar por hora</Link>.
      </p>

      <h2 id="id-impositivo">que es el id impositivo en factura e</h2>
      <p>
        Es el número fiscal del cliente en su país (VAT, EIN, RFC, NIF). El detalle está en la guía
        de <Link href="/blog/factura-e-servicios-al-exterior">factura E</Link>. El invoice de
        Registruti no tiene un campo para ese dato.
      </p>
    </>
  );
}
