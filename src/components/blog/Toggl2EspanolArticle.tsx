import Link from "next/link";
import SumaTusHoras from "@/components/blog/SumaTusHoras";

/**
 * Cuerpo de "Toggl 2.0 en español: qué cambió y cuánto sale".
 * Se renderiza dentro de un contenedor `.article`.
 *
 * Solo afirma lo que el sitio y la documentación de Toggl publican, revisado
 * el 11 de diciembre de 2026. No mezcla esos precios con los de la
 * comparación contra Toggl Track (julio de 2026): son páginas distintas y
 * esta no las corrige. Lo que no está en las fuentes citadas al cierre no
 * entra.
 */
export default function Toggl2EspanolArticle() {
  return (
    <>
      <p>
        <strong>Toggl 2.0</strong> es el nombre que Toggl usó, durante unos meses, para el producto
        que antes llamaba Toggl Focus. En septiembre de 2026 ese producto pasó a ser el principal y
        quedó llamado Toggl. Quien se registra ahora entra a esa experiencia, en la web, el celular
        y el escritorio. Toggl Track no se apagó.
      </p>
      <p>
        Esta guía responde tres cosas que el sitio oficial publica, leídas el 11 de diciembre de
        2026: qué cambió respecto de Toggl Track, si la interfaz está en español y cuánto salen los
        planes. La comparación con
        Registruti, para quien quiere dejar Toggl Track, está en{" "}
        <Link href="/alternativa-toggl-track">alternativa a Toggl Track</Link> y en{" "}
        <Link href="/blog/mejores-alternativas-toggl-track">
          las alternativas a Toggl Track
        </Link>
        . Los precios de esas páginas son los de Toggl Track a julio de 2026. Los de acá son los
        del producto nuevo, leídos el 11 de diciembre de 2026.
      </p>

      <blockquote>
        <p>
          <strong>Transparencia:</strong> este blog es de Registruti. Abajo están solo datos que
          Toggl publica en su sitio o en su documentación, con el enlace al final. Lo que no
          pudimos verificar no está.
        </p>
      </blockquote>

      <SumaTusHoras
        intro="En el producto nuevo, las tarifas facturables (billable rates) no están en el plan Free: la documentación las pone en Starter y en los planes de arriba. Si lo que necesitás es anotar horas por cliente y pasarle el detalle para que pague, esa es la diferencia que importa al mirar el precio."
      />

      <h2 id="que-cambio">Toggl Track y Toggl 2.0</h2>
      <p>
        Toggl lo describe como la evolución de Toggl Track, del mismo equipo: el registro de horas,
        más planificación, capacidad y rentabilidad en el mismo producto. El anuncio, actualizado
        el 4 de diciembre de 2026, suma tableros tipo Kanban, diagramas de Gantt, un calendario
        para planificar y un panel de proyecto con horas registradas contra las estimadas, horas
        facturables y no facturables, montos facturables y una fecha de fin que se actualiza cuando
        se cargan horas.
      </p>
      <p>
        La página que compara los dos productos, y que fecha el cambio en septiembre de 2026,
        agrega planificación de capacidad, gestión de ausencias, más reportes, gestión de tareas y
        de proyectos, y un asistente de IA. También dice que el registro sigue pudiendo ser un
        timer, una carga al final del día, un bloque de foco o un registro automático, y que no hay
        capturas de pantalla, registro de teclas ni cámara.
      </p>
      <p>Lo que la documentación dice que se mantiene, si venís de Toggl Track:</p>
      <ul>
        <li>
          <strong>La misma cuenta.</strong> Se entra con la cuenta de Toggl que ya tenés. No es un
          registro aparte.
        </li>
        <li>
          <strong>La misma estructura</strong> de organización y espacio de trabajo, y los mismos
          objetos de base: clientes, proyectos, tareas, etiquetas y registros de tiempo.
        </li>
        <li>
          <strong>Toggl Track sigue andando</strong> en la web, el escritorio y el celular. No hay
          migración obligatoria ni una fecha de cierre anunciada. La misma página dice que Toggl
          Plan también sigue disponible.
        </li>
      </ul>
      <p>
        Hay diferencias de nombres y de uso. En la tabla de equivalencias, Toggl aclara que en
        algunas pantallas el producto nuevo sigue diciendo “Toggl 2.0”, y que es el mismo producto.
        Un registro de tiempo pasa a llamarse time log y puede ser tiempo ya trabajado o tiempo
        planificado. Una tarea puede existir sin proyecto. El estado facturable se puede marcar en
        el registro, aparte de la tarea o del proyecto.
      </p>

      <h2 id="espanol">¿Toggl 2.0 está en español?</h2>
      <p>
        La documentación del perfil dice que Toggl 2.0 se muestra en el idioma que elijas ahí, y
        que al 11 de diciembre de 2026 soportan alemán, inglés, español, estonio, francés, italiano,
        japonés, portugués de
        Brasil, esloveno, filipino y chino. El ajuste está en el perfil, en país e idioma.
      </p>
      <p>
        Eso no describe a Toggl Track. El artículo de ayuda “Is Toggl Track available in other
        languages?”, actualizado el 24 de julio de 2026, dice que la aplicación web de Track está
        solo en inglés, y que las apps móviles de Track soportan inglés, japonés, portugués de
        Brasil y francés según el idioma del dispositivo. La misma página dice que unas pruebas de
        más idiomas se discontinuaron por problemas de rendimiento.
      </p>
      <p>
        Esta guía no califica la traducción. La documentación dice que el español es uno de los
        idiomas a los que Toggl 2.0 se traduce. No dice que todas las pantallas estén completas ni
        cómo se lee.
      </p>

      <h2 id="precios">Cuánto sale</h2>
      <p>
        Precios leídos el 11 de diciembre de 2026 en toggl.com/pricing, que tiene un selector
        Annual / Monthly. Los importes de la tabla son por usuario por mes, como los muestra esa
        página. La documentación aclara que se cobra por licencia (un asiento pago), no por cada
        persona activa: un asiento vacío se sigue facturando hasta que un administrador lo saque.
      </p>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Plan</th>
              <th>Pago anual</th>
              <th>Mes a mes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Free</td>
              <td>USD 0</td>
              <td>USD 0</td>
            </tr>
            <tr>
              <td>Starter</td>
              <td>USD 9 por usuario por mes</td>
              <td>USD 12 por usuario por mes</td>
            </tr>
            <tr>
              <td>Premium</td>
              <td>USD 16 por usuario por mes</td>
              <td>USD 24 por usuario por mes</td>
            </tr>
            <tr>
              <td>Enterprise</td>
              <td>Sin precio publicado</td>
              <td>Sin precio publicado</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        En la vista anual, la tarjeta de Premium dice “Best value” y “Save up to 33% • 4 months on
        us”. La documentación de planes dice que pagar el año ahorra 25% en Starter y 33% en
        Premium, y que eso equivale a 3 meses en Starter y 4 en Premium respecto de pagar mes a
        mes. USD 9 es el 75% de USD 12, y USD 16 es dos tercios de USD 24. Enterprise, en la misma
        documentación, es “Custom pricing”: la página ofrece contactar a ventas, sin un número.
      </p>
      <p>
        El plan Free es USD 0. La página de precios dice que es gratis para siempre y, en las
        preguntas, que alcanza hasta 3 usuarios. La documentación de planes pone el mismo tope: 3
        miembros. Ahí también dice qué suma cada plan pago, entre otras cosas:
      </p>
      <ul>
        <li>
          <strong>Starter</strong> agrega tarifas facturables, lo básico de capacidad (ausencias
          personales, feriados y horarios flexibles), reportes de equipo y poder partir un registro
          en dos.
        </li>
        <li>
          <strong>Premium</strong> agrega paneles de proyecto y reportes de rentabilidad,
          aprobación de horas, reportes de utilización y de carga de trabajo, campos personalizados
          e inicio de sesión único (SSO).
        </li>
      </ul>
      <p>
        Crear, finalizar y descargar un invoice, y marcarlo como pago, la documentación lo incluye
        en todos los planes, también en Free, con el importe cargado a mano y el pie “Made with
        Toggl” en el PDF. Las tarifas guardadas, el logo en el invoice y la opción de ocultar ese
        pie arrancan en Starter. Las tarifas facturables también: el Free no las tiene.
      </p>
      <p>Hay dos complementos pagos, encima de un plan pago. El Free no los puede contratar:</p>
      <ul>
        <li>
          <strong>Time Off Management:</strong> USD 2 por usuario por mes, o USD 24 por usuario por
          año, según la documentación de planes. En la página de precios figura a USD 2 por usuario
          por mes en la vista anual y en la mensual. La documentación dice que la prueba dura 30
          días y no pide tarjeta.
        </li>
        <li>
          <strong>Capacity Management:</strong> USD 6 por usuario por mes, o USD 60 por usuario por
          año, según la misma documentación. En la página de precios, la vista mensual muestra USD
          6 y la anual muestra USD 5 por usuario por mes, con USD 6 tachado y el texto “Save 17%”.
          USD 60 al año son USD 5 por mes. La documentación agrega que, al terminar la prueba de 30
          días, el complemento se suma al plan y se factura, salvo que un administrador desactive
          esa opción antes del vencimiento.
        </li>
      </ul>
      <p>
        La página de precios muestra un botón de prueba de 30 días en Starter y en Premium, y dice
        que el plan Free es gratis para siempre y que esa prueba “has no strings attached”. No
        detalla, en las páginas que revisamos, si la prueba de los planes pide tarjeta o si se
        renueva sola. Eso queda afuera.
      </p>

      <h2 id="si-ya-usas-track">Si ya pagás Toggl Track</h2>
      <p>
        La guía para administradores dice que una organización paga de Toggl Track recibe el plan
        equivalente de Toggl, con la misma cantidad de licencias, sin cargo extra mientras la
        suscripción de Track siga activa: Starter con Starter, Premium con Premium, Enterprise con
        Enterprise. También dice que las funciones no son idénticas entre los dos productos, y que
        subir de plan en Toggl o sumar un complemento pago puede cambiar el precio.
      </p>
      <p>
        Pasar el histórico es una importación, y hay una sincronización opcional para que los
        cambios nuevos viajen entre los dos productos. El paso a paso está en esa guía de Toggl, no
        acá. Para volver a Track, la tabla de equivalencias indica el ícono de Track en el
        selector de productos.
      </p>
      <p>
        Si lo que estás decidiendo es con qué herramienta facturar horas siendo freelancer, y no
        cómo migrar un equipo, la comparación que te sirve es{" "}
        <Link href="/alternativa-toggl-track">Registruti frente a Toggl Track</Link>.
      </p>

      <p>
        <em>
          Datos verificados el 11 de diciembre de 2026 en el sitio y la documentación oficial de
          Toggl: el anuncio{" "}
          <a
            href="https://toggl.com/product/toggl-flagship-product"
            target="_blank"
            rel="noopener noreferrer"
          >
            Toggl is Now Our Flagship Product
          </a>{" "}
          (la página dice “Last updated: 4 December 2026”),{" "}
          <a href="https://toggl.com/track-users-demo" target="_blank" rel="noopener noreferrer">
            Toggl vs Toggl Track
          </a>
          ,{" "}
          <a href="https://toggl.com/pricing" target="_blank" rel="noopener noreferrer">
            toggl.com/pricing
          </a>
          , la documentación de{" "}
          <a
            href="https://docs.toggl.com/your-profile-settings-in-toggl"
            target="_blank"
            rel="noopener noreferrer"
          >
            perfil e idioma
          </a>
          , de{" "}
          <a
            href="https://docs.toggl.com/plans-and-pricing-compared"
            target="_blank"
            rel="noopener noreferrer"
          >
            planes y precios
          </a>
          , de{" "}
          <a
            href="https://docs.toggl.com/toggl-plans-whats-included"
            target="_blank"
            rel="noopener noreferrer"
          >
            qué incluye cada plan
          </a>
          , de la{" "}
          <a
            href="https://docs.toggl.com/how-does-toggl-compare-to-toggl-track"
            target="_blank"
            rel="noopener noreferrer"
          >
            comparación con Toggl Track
          </a>{" "}
          y la{" "}
          <a
            href="https://docs.toggl.com/admin-guide-switching-to-toggl-from-toggl-track"
            target="_blank"
            rel="noopener noreferrer"
          >
            guía para administradores
          </a>
          , la tabla{" "}
          <a
            href="https://docs.toggl.com/toggl-track-features-and-their-toggl-equivalents"
            target="_blank"
            rel="noopener noreferrer"
          >
            Where did it go?
          </a>{" "}
          y el artículo de ayuda{" "}
          <a
            href="https://support.toggl.com/en-us/article/is-toggl-track-available-in-other-languages-193cez1/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Is Toggl Track available in other languages?
          </a>{" "}
          (la página dice “Updated on: 07/24/2026”). Si un precio, un idioma o una fecha no está en
          esas páginas, no está en esta guía. Pueden cambiar: volvé a mirarlas antes de contratar.
        </em>
      </p>
    </>
  );
}
