import Link from "next/link";
import SumaTusHoras from "@/components/blog/SumaTusHoras";

/**
 * Cuerpo de "Monotributo y cobrar del exterior".
 * Se renderiza dentro de un contenedor `.article`.
 *
 * Complemento de la guía de factura E: aquella es el paso a paso en ARCA;
 * esta es qué significa ese cobro dentro del monotributo. Solo afirma lo que
 * ARCA publica en las páginas citadas en el cierre, y deja afuera derechos de
 * exportación, ingresos brutos y normas cambiarias, donde las fuentes no
 * cierran en una sola regla.
 */
export default function MonotributoExteriorArticle() {
  return (
    <>
      <p>
        <strong>Cobrar del exterior no te saca del monotributo.</strong> Seguís en el mismo régimen.
        Lo que cambia es el comprobante y la cuenta en pesos: una exportación de servicios se
        respalda con factura E, y el equivalente en pesos de esa factura entra en los límites de
        facturación. No es un dólar que “no cuenta”.
      </p>
      <p>
        Esta guía es el complemento de{" "}
        <Link href="/blog/factura-e-servicios-al-exterior">cómo hacer la factura E en ARCA</Link>.
        Allá está el paso a paso de las pantallas. Acá está qué tenés que tener resuelto antes, qué
        suma a tus topes y qué no hace falta inscribir. El documento que tu cliente usa para
        pagarte es otro: el{" "}
        <Link href="/blog/invoice-para-clientes-del-exterior">invoice para clientes del exterior</Link>.
      </p>

      <SumaTusHoras
        intro="El importe en dólares o euros de la factura E sale de las horas del período por tu tarifa en esa moneda. El equivalente en pesos lo calcula ARCA al emitir; no lo armes vos con una cotización de otro lado."
      />

      <h2 id="que-es">Qué cuenta como exportación</h2>
      <p>
        En la página de exportación de servicios del monotributo, ARCA la define como una prestación
        hecha en el país, sin relación de dependencia, cuya utilización económica se hace en el
        exterior. Diseñar para una empresa de Estados Unidos, programar para una de España o
        escribir para una agencia de México entran en esa definición si el servicio se usa allá.
      </p>
      <ul>
        <li>
          <strong>No es exportación</strong> un cliente argentino que te paga en dólares. Eso se
          factura con <Link href="/blog/factura-c">factura C</Link>, como cualquier venta local.
        </li>
        <li>
          <strong>Tampoco</strong>, en general, una empresa del exterior que te contrata para un
          servicio que se usa en Argentina. Ahí el tratamiento depende del caso: definilo con tu
          contador antes de emitir.
        </li>
        <li>
          <strong>No aplica</strong> si trabajás en relación de dependencia. La definición de ARCA
          pide que no medie ese vínculo.
        </li>
      </ul>

      <h2 id="factura-e">Factura E, no factura C</h2>
      <p>
        ARCA lo dice en la ayuda de facturación del monotributo: los monotributistas emiten
        comprobantes electrónicos tipo C, excepto en una exportación, que se emite con comprobantes
        tipo E. La E puede hacerse en moneda extranjera o en pesos, desde Comprobantes en línea, y
        hace falta un punto de venta nuevo habilitado para “Comprobantes de exportación”. Si en el
        punto de venta de tus facturas C no aparece la E, es por eso. El resto de los campos (país,
        identificación del cliente, tipo de exportación “servicios”) está en la{" "}
        <Link href="/blog/factura-e-servicios-al-exterior">guía de la factura E</Link>.
      </p>
      <p>
        La factura E, igual que la C, no discrimina IVA: el precio que cargás es el total. Esta
        guía no cubre al responsable inscripto ni el crédito fiscal de las compras vinculadas a la
        exportación. Si estás en IVA, eso va con tu contador.
      </p>

      <h2 id="topes">El equivalente en pesos y los topes</h2>
      <p>
        ARCA permite exportar servicios en el monotributo sin superar los límites de facturación de
        la categoría máxima de tu actividad. Esos límites están publicados en pesos, en la tabla de
        categorías, y cambian. No los copies de un blog: miralos en ARCA el día que facturás.
      </p>
      <p>
        Si la factura está en dólares o en euros, el número que se compara con ese tope no es el
        monto en moneda extranjera. Es el equivalente en pesos que queda en el comprobante. Por eso
        un mes igual en dólares puede acercarte al tope, o pasarlo, cuando se mueve la cotización.
      </p>
      <p>
        La cotización, además, ARCA no la describe igual en las dos páginas. En exportación de
        servicios del monotributo habla del tipo de cambio comprador del Banco Nación del día
        anterior a la emisión. En la página de comprobantes de exportación habla del tipo de cambio
        vendedor divisa del Banco Nación al cierre del día hábil anterior. No elijas una de las dos
        a mano, ni uses la de una casa de cambio. Al emitir, el sistema carga una cotización: esa
        es la que queda en la factura, y ese equivalente en pesos es el que anotás para los topes.
      </p>
      <p>
        Llevá la suma mes a mes. El límite que importa para seguir en el régimen es el de la
        categoría máxima de tu actividad, no solo el de la categoría en la que estás hoy.
      </p>

      <h2 id="no-hace-falta">Qué no hace falta hacer</h2>
      <ul>
        <li>
          <strong>Inscribirte en el Registro de exportadores.</strong> ARCA dice que el
          monotributista no tiene esa obligación.
        </li>
        <li>
          <strong>Pasarte de régimen para poder exportar.</strong> Podés exportar servicios dentro
          del monotributo, con el límite de facturación de arriba.
        </li>
        <li>
          <strong>Armar vos el equivalente en pesos</strong> para “ver si entrás”. Esperá el de la
          factura. Una cuenta paralela con otra cotización te hace creer que estás holgado, o que
          te pasaste, sin que sea verdad.
        </li>
      </ul>
      <p>
        Qué pasa con el dinero una vez cobrado (en qué cuenta entra, qué podés hacer con los
        dólares) no está en la página de monotributo y cambia con la norma del banco. Confirmalo
        con tu contador y con el banco. Cómo decirle al cliente dónde mandar el pago está en la{" "}
        <Link href="/blog/invoice-para-clientes-del-exterior">guía del invoice</Link>.
      </p>

      <h2 id="orden">En qué orden se cobra</h2>
      <ol>
        <li>
          Cerrá horas y tarifa en la moneda del cliente. La tarifa de un cliente del exterior no
          sale de convertir la de tus clientes locales: se calcula en la{" "}
          <Link href="/cuanto-cobrar-por-hora">calculadora de cuánto cobrar por hora</Link>, con las
          comisiones de cobro dentro de la cuenta.
        </li>
        <li>
          Mandá el invoice con el detalle y los datos de pago.{" "}
          <Link href="/invoice-de-ejemplo">Así se ve uno</Link>.
        </li>
        <li>
          Emití la factura E por el mismo período, la misma moneda y el mismo total. Anotá el
          equivalente en pesos que te dejó ARCA.
        </li>
      </ol>

      <h2 id="errores">Errores comunes</h2>
      <ul>
        <li>
          <strong>Factura C “porque estoy en el monotributo”.</strong> El monotributo usa C para el
          mercado local y E para la exportación. Las dos existen dentro del régimen.
        </li>
        <li>
          <strong>Creer que los dólares no suman.</strong> Suma el equivalente en pesos de la
          factura, contra topes que están en pesos.
        </li>
        <li>
          <strong>Mirar solo la categoría en la que estás hoy.</strong> ARCA condiciona la
          exportación a no superar el límite de facturación de la categoría máxima de tu actividad.
          Ese es el número que tenés que tener a la vista, además del de tu categoría actual.
        </li>
        <li>
          <strong>El punto de venta de siempre.</strong> Sin un punto de venta habilitado para
          comprobantes de exportación, la factura E no aparece en la lista.
        </li>
      </ul>

      <p>
        <em>
          Esta guía sigue lo que ARCA publica a diciembre de 2026 en “Exportación de servicios” del
          monotributo, en la ayuda “¿Cómo facturo?” y en “Comprobantes alcanzados” de derechos de
          exportación de servicios. Las dos primeras y la tercera no describen la misma cotización
          del Banco Nación: por eso la guía manda a usar la que carga el sistema. Los montos de las
          categorías, los derechos de exportación y las normas sobre las divisas cobradas no están
          desarrollados acá porque cambian o no cierran en una sola regla. Confirmalos en ARCA y
          con tu contador.
        </em>
      </p>
    </>
  );
}
