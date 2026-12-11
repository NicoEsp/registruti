import Link from "next/link";
import SumaTusHoras from "@/components/blog/SumaTusHoras";

/**
 * Cuerpo de "Horas facturables: qué son y cómo calcularlas".
 * Se renderiza dentro de un contenedor `.article`.
 *
 * Guía práctica del cluster de tarifa: la calculadora de tarifa divide por
 * horas facturables, la de horas suma entrada y salida, y el post de control
 * de horas es el registro. Esta pieza es la cuenta de en medio: qué hora se
 * cobra, la tarifa efectiva y el reporte que ve el cliente. El ejemplo usa
 * números elegidos para que la división cierre; no es un promedio ni una
 * tarifa recomendada.
 */
export default function HorasFacturablesArticle() {
  return (
    <>
      <p>
        <strong>Una hora facturable</strong> es una hora de trabajo que le cobrás a un cliente. Una
        hora no facturable es trabajo de tu negocio que no entra en ninguna factura: buscar
        clientes, cotizar, contestar mails internos, aprender una herramienta, emitir la factura y
        perseguir el cobro. Las dos se registran. Solo las primeras se multiplican por la tarifa.
      </p>
      <p>
        Esta guía es la cuenta que va entre el registro y el precio. Cómo anotar cada día, sin que
        se escape nada, está en{" "}
        <Link href="/blog/control-de-horas-trabajadas">control de horas trabajadas</Link>. La tarifa
        que tenés que cobrar, usando solo las horas facturables del año, está en la{" "}
        <Link href="/cuanto-cobrar-por-hora">calculadora de cuánto cobrar por hora</Link>. Si la
        duda es si ese trabajo se cobra por hora o con un precio cerrado, la guía es{" "}
        <Link href="/blog/cobrar-por-hora-o-por-proyecto">cobrar por hora o por proyecto</Link>.
      </p>

      <SumaTusHoras
        intro="El reporte de horas sale de las horas facturables del período por la tarifa de ese cliente. Si en esa suma metés administración, o si pasás mal los minutos a decimal, el total que ve el cliente no es el del trabajo."
      />

      <h2 id="que-son">Qué es facturable y qué no</h2>
      <p>
        La regla es una: si hay un cliente que acordó pagar ese trabajo, la hora es facturable. Si
        el trabajo existe para que tu negocio funcione, no lo es, aunque te haya llevado la tarde.
      </p>
      <ul>
        <li>
          <strong>Facturable.</strong> Diseñar la pantalla que el cliente pidió, la reunión de
          avance de ese proyecto, una corrección dentro de lo pactado, la hora de soporte que el
          retainer incluye.
        </li>
        <li>
          <strong>No facturable.</strong> Armar una propuesta para alguien que todavía no te
          contrató, actualizar tu portfolio, el mail de “¿pudiste ver el invoice?”, la
          contabilidad, un curso.
        </li>
        <li>
          <strong>Depende de lo que escribieron.</strong> Una llamada para entender el problema, si
          el acuerdo dice que se cobra, es facturable. Si la ofreciste gratis para cotizar, no. El
          criterio se fija antes, no cuando llega la factura.
        </li>
      </ul>
      <p>
        Registrar las no facturables no es para inflar el reporte. Es para ver cuánto te cuesta, en
        horas, conseguir y administrar cada peso que facturás. En la planilla de la guía de control
        de horas, eso queda como un cliente “Mi negocio” con tarifa cero.
      </p>

      <h2 id="como-calcular">Cómo calcular las horas facturables</h2>
      <p>Son tres pasos, y el orden importa. Mezclarlos es lo que desalinea el total.</p>
      <ol>
        <li>
          <strong>Sumá las horas trabajadas del día.</strong> Salida menos entrada, menos
          descansos. La{" "}
          <Link href="/calculadora-de-horas-trabajadas">calculadora de horas trabajadas</Link> hace
          esa cuenta por día y por semana. Todavía no son horas facturables: son todo lo que
          laburaste.
        </li>
        <li>
          <strong>Quedate solo con las que tienen cliente y se cobran.</strong> El resto se anota
          aparte. Si el viernes reconstruís la semana de memoria, lo que se pierde casi siempre son
          horas facturables cortas: el mail, la llamada, la revisión.
        </li>
        <li>
          <strong>Pasá el total a decimal y multiplicalo por la tarifa de ese cliente.</strong> Los
          minutos se dividen por 60. 7 horas y 45 minutos son 7,75, no 7,45. 7,45 son 7 horas y 27
          minutos: si lo usás como si fueran 45, le cobrás de menos.
        </li>
      </ol>
      <p>
        Si redondeás a bloques de 15 minutos, redondeá al registrar, con un criterio fijo, y no
        otra vez al armar el reporte. 0:15 es 0,25; 0:30 es 0,50; 0:45 es 0,75.
      </p>

      <h2 id="tarifa-efectiva">La tarifa efectiva no es la que ve el cliente</h2>
      <p>
        La tarifa del cliente es lo que acordaron por cada hora facturable. La tarifa efectiva es
        lo facturado en el período, dividido por todas las horas que trabajaste, incluidas las que
        nadie pagó.
      </p>
      <ul>
        <li>
          <strong>Importe del período</strong> = horas facturables en decimal × tarifa de ese
          cliente. Si hay varios clientes, se suma el importe de cada uno.
        </li>
        <li>
          <strong>Tarifa efectiva</strong> = importe facturado ÷ todas las horas trabajadas del
          período.
        </li>
      </ul>
      <p>
        Sirven para dos decisiones distintas. Para <em>fijar</em> la tarifa, se divide lo que
        necesitás facturar en el año por las horas facturables, no por las 160 de un empleo: esa es
        la cuenta de la{" "}
        <Link href="/cuanto-cobrar-por-hora">calculadora de cuánto cobrar por hora</Link>. Para{" "}
        <em>mirar para atrás</em> una semana o un mes, la tarifa efectiva te dice si el tiempo que
        no cobraste te comió el número. Si la efectiva queda lejos de la tarifa, el problema está
        en las horas que no se facturan o en una tarifa baja, no en la multiplicación.
      </p>

      <h2 id="reporte">El reporte de horas para el cliente</h2>
      <p>
        El reporte es el documento que el cliente lee para aprobar el pago. No es tu planilla
        completa y no es la factura de ARCA. Lleva solo el trabajo de ese cliente, en el período
        que están cerrando.
      </p>
      <ul>
        <li>
          <strong>Período.</strong> Fechas de inicio y fin, las mismas del invoice. “Septiembre” sin
          días alcanza si el acuerdo es el mes calendario; si no, escribí los días.
        </li>
        <li>
          <strong>Una línea por bloque de trabajo.</strong> Fecha, descripción y horas. La
          descripción es verbo más entregable: “Diseño de la pantalla de checkout, primera
          versión”. “Trabajo en el proyecto” no le dice qué está pagando.
        </li>
        <li>
          <strong>El cierre.</strong> Horas totales, tarifa por hora e importe. Si hay un redondeo,
          ya está aplicado en las líneas, no solo en el total.
        </li>
      </ul>
      <p>
        No van las horas de otros clientes ni las no facturables. Tus costos y la comisión de la
        plataforma tampoco se restan del reporte ni del invoice: el total que el cliente aprobó no
        se toca. Esos gastos bajan lo que te queda neto, no la tarifa efectiva. El importe del
        reporte y el del invoice tienen que ser el mismo número.
      </p>

      <h2 id="ejemplo">Ejemplo: una semana, de las horas al reporte</h2>
      <p>
        Los números de abajo están elegidos para que la cuenta se pueda seguir. No son un promedio
        de freelancers ni una tarifa para copiar. Norte se cobra a USD 40 la hora y Sur a USD 50.
      </p>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Día</th>
              <th>Trabajo</th>
              <th>Cliente</th>
              <th>¿Se cobra?</th>
              <th>Horas</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Lunes</td>
              <td>Diseño de la home</td>
              <td>Norte</td>
              <td>Sí</td>
              <td>5:00</td>
            </tr>
            <tr>
              <td>Lunes</td>
              <td>Propuesta para un cliente nuevo</td>
              <td>—</td>
              <td>No</td>
              <td>1:30</td>
            </tr>
            <tr>
              <td>Martes</td>
              <td>Ajustes de la home</td>
              <td>Norte</td>
              <td>Sí</td>
              <td>4:00</td>
            </tr>
            <tr>
              <td>Martes</td>
              <td>Mails y administración</td>
              <td>—</td>
              <td>No</td>
              <td>1:00</td>
            </tr>
            <tr>
              <td>Miércoles</td>
              <td>Research de usuarios</td>
              <td>Sur</td>
              <td>Sí</td>
              <td>6:00</td>
            </tr>
            <tr>
              <td>Jueves</td>
              <td>Iteración de pantallas</td>
              <td>Norte</td>
              <td>Sí</td>
              <td>3:30</td>
            </tr>
            <tr>
              <td>Jueves</td>
              <td>Llamada comercial</td>
              <td>—</td>
              <td>No</td>
              <td>0:45</td>
            </tr>
            <tr>
              <td>Viernes</td>
              <td>Entrega del research</td>
              <td>Sur</td>
              <td>Sí</td>
              <td>2:15</td>
            </tr>
            <tr>
              <td>Viernes</td>
              <td>Emitir facturas y seguir un cobro</td>
              <td>—</td>
              <td>No</td>
              <td>1:00</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Horas trabajadas: <strong>25:00</strong>. Facturables: <strong>20:45</strong>. No
        facturables: <strong>4:15</strong>.
      </p>
      <p>
        En decimal, 20:45 son 20,75 (45 ÷ 60 = 0,75) y 4:15 son 4,25. Norte tiene 5:00 + 4:00 +
        3:30 = 12:30, o sea 12,50 horas, no 12,30. Sur tiene 6:00 + 2:15 = 8:15, o sea 8,25 horas.
      </p>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Horas</th>
              <th>Decimal</th>
              <th>Tarifa</th>
              <th>Importe</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Norte</td>
              <td>12:30</td>
              <td>12,50</td>
              <td>USD 40</td>
              <td>USD 500,00</td>
            </tr>
            <tr>
              <td>Sur</td>
              <td>8:15</td>
              <td>8,25</td>
              <td>USD 50</td>
              <td>USD 412,50</td>
            </tr>
            <tr>
              <td>Sin cliente</td>
              <td>4:15</td>
              <td>4,25</td>
              <td>—</td>
              <td>USD 0,00</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Lo facturado en la semana es 500 + 412,50 = <strong>USD 912,50</strong>. La tarifa efectiva
        es 912,50 ÷ 25 = <strong>USD 36,50</strong> por cada hora trabajada. Norte sigue viendo USD
        40 y Sur USD 50: la efectiva no se le manda a nadie. Es tuya, para saber qué te rindió la
        semana.
      </p>
      <p>
        El reporte que recibe Norte tiene tres líneas (diseño de la home, ajustes, iteración),
        12:30 en total, USD 40 y USD 500. No aparecen Sur ni la propuesta, ni los mails, ni la
        llamada, ni el rato de facturar. El de Sur tiene el research y la entrega, 8:15, USD 50 y
        USD 412,50. Esos dos importes son los de los invoices.
      </p>

      <h2 id="errores">Errores comunes</h2>
      <ul>
        <li>
          <strong>Dividir el sueldo deseado por todas las horas que trabajás.</strong> Eso mete en
          el precio las horas que nadie paga y te deja corto. La división de la tarifa usa horas
          facturables.
        </li>
        <li>
          <strong>Tratar 7:45 como 7,45.</strong> El cliente paga 7,75 horas, o 7 horas y 45
          minutos. No es el mismo número.
        </li>
        <li>
          <strong>Mandar la planilla entera.</strong> El cliente de Norte no tiene que ver las horas
          de Sur ni tu administración. El reporte es un recorte, con el mismo total que el invoice.
        </li>
        <li>
          <strong>No anotar lo que no se cobra.</strong> La factura sale igual. Lo que no sale es la
          tarifa efectiva, y un mes “lleno” puede haber rendido poco.
        </li>
        <li>
          <strong>Cobrar la propuesta y la cobranza como si fueran del proyecto.</strong> Si no
          estaba en el acuerdo, no es una hora facturable. Ponerla en el reporte es el conflicto,
          no el orden.
        </li>
      </ul>

      <p>
        <em>
          El ejemplo es una cuenta para seguir el método: horas, decimales e importes cierran entre
          sí, y las tarifas no salen de un relevamiento. Tu número sale de tus horas y de tu
          tarifa, no de esta tabla.
        </em>
      </p>
    </>
  );
}
