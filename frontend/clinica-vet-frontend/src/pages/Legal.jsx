import { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import logoClinica from '../assets/logo_clinica.png';
import { EMPRESA as E, FECHA_LEGAL } from '../legal/empresa';

// ─────────────────────────────────────────────────────────────
// Términos y condiciones + Aviso de privacidad (rutas públicas).
// Documentos largos para leerse con calma: una columna de lectura
// de ~68 caracteres, índice de cláusulas a un lado en pantallas
// anchas y numeración real (las cláusulas se citan por número).
// ─────────────────────────────────────────────────────────────

const P = ({ children }) => <p className="mt-3 leading-relaxed text-slate-700 dark:text-slate-300">{children}</p>;
const L = ({ items }) => (
  <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed text-slate-700 marker:text-slate-400 dark:text-slate-300">
    {items.map((t, i) => <li key={i}>{t}</li>)}
  </ul>
);
const Correo = () => (
  <a href={`mailto:${E.correo}`} className="font-medium text-violet-700 underline underline-offset-2 dark:text-violet-300">{E.correo}</a>
);

function Documento({ titulo, intro, secciones }) {
  useEffect(() => {
    document.title = `${titulo} | Vai-Vet`;
    // Un enlace a una cláusula (/terminos#planes) llega directo a ella;
    // si no, se empieza arriba (al cambiar entre los dos documentos).
    const id = window.location.hash.slice(1);
    const destino = id && document.getElementById(id);
    if (destino) destino.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [titulo]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img src={logoClinica} alt="" className="h-9 w-9 rounded-md bg-white object-cover object-top" />
            <span className="font-bold">Vai-Vet</span>
          </Link>
          <nav aria-label="Documentos legales" className="flex gap-1 text-sm">
            {[['/terminos', 'Términos y condiciones'], ['/privacidad', 'Aviso de privacidad']].map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `rounded-md px-3 py-1.5 font-medium ${isActive
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-10 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
        <nav aria-label="Índice" className="hidden lg:block">
          <ol className="sticky top-8 space-y-1.5 text-sm">
            {secciones.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="flex gap-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                  <span className="w-5 shrink-0 tabular-nums">{i + 1}.</span>{s.titulo}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="max-w-[68ch]">
          <h1 className="text-3xl font-extrabold tracking-tight">{titulo}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Última actualización: {FECHA_LEGAL}</p>
          <div className="mt-6 text-[1.0625rem]">{intro}</div>

          {secciones.map((s, i) => (
            <section key={s.id} id={s.id} className="mt-10 scroll-mt-6">
              <h2 className="text-lg font-bold">
                <span className="mr-2 tabular-nums text-slate-400">{i + 1}.</span>{s.titulo}
              </h2>
              <div className="text-[1.0625rem]">{s.cuerpo}</div>
            </section>
          ))}

          <p className="mt-14 border-t border-slate-200 pt-6 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {E.producto} es un servicio de {E.nombreComercial}. ¿Dudas sobre este documento? Escríbenos a <Correo />.
          </p>
        </article>
      </div>
    </div>
  );
}

// ── Términos y condiciones ───────────────────────────────────
export function Terminos() {
  const secciones = [
    {
      id: 'quienes', titulo: 'Quiénes somos',
      cuerpo: <>
        <P>{E.producto} es un sistema en línea para la operación de clínicas veterinarias, desarrollado y operado por {E.titular} (en adelante, “{E.nombreComercial}”, “nosotros”){E.rfc ? `, con RFC ${E.rfc},` : ','} con domicilio en {E.domicilio}.</P>
        <P>Estos términos regulan el uso de {E.producto} por la clínica que crea la cuenta (“la clínica”) y por las personas a las que la clínica da acceso (“usuarios”).</P>
      </>,
    },
    {
      id: 'aceptacion', titulo: 'Aceptación',
      cuerpo: <P>Al registrar una clínica, la persona que lo hace declara que tiene facultades para obligarla y que acepta estos términos y el Aviso de privacidad. Si no estás de acuerdo, no registres la clínica ni uses el servicio.</P>,
    },
    {
      id: 'servicio', titulo: 'El servicio',
      cuerpo: <>
        <P>{E.producto} permite llevar la agenda, el flujo del día, expedientes, consultas, internamiento, vacunas, estética, inventario, cobros, recordatorios y reportes de la clínica.</P>
        <P><strong>Es una herramienta de apoyo, no sustituye el criterio profesional.</strong> Las calculadoras de dosis, fluidos y toxicología, así como cualquier sugerencia del sistema, son orientativas: el médico veterinario responsable debe verificar cada indicación antes de aplicarla. {E.nombreComercial} no presta servicios veterinarios ni es responsable de las decisiones clínicas de la clínica.</P>
        <P>Los recordatorios por WhatsApp se envían desde los dispositivos y cuentas de la clínica; {E.producto} solo prepara el mensaje.</P>
      </>,
    },
    {
      id: 'cuentas', titulo: 'Cuentas y usuarios',
      cuerpo: <L items={[
        'La cuenta de la clínica es la cuenta administradora: da de alta y de baja a los usuarios y decide qué rol tiene cada uno.',
        'La clínica es responsable de mantener seguras sus contraseñas y de lo que hagan sus usuarios dentro del sistema.',
        'Cada usuario es personal y no se comparte. El número de usuarios activos depende del plan contratado.',
        'Si sospechas de un acceso no autorizado, cambia las contraseñas y avísanos de inmediato.',
      ]} />,
    },
    {
      id: 'planes', titulo: 'Planes, pagos y facturación',
      cuerpo: <>
        <L items={[
          'Los planes y sus precios vigentes se muestran en la sección “Plan y pagos”. Los precios están en pesos mexicanos.',
          'Los planes de pago se cobran por mes adelantado con tarjeta, a través de Stripe, y se renuevan automáticamente cada mes hasta que la clínica los cancele. También podemos acordar el pago por transferencia.',
          'Al cambiar a un plan superior se cobra la diferencia proporcional a los días que faltan del mes.',
          'La cancelación surte efecto al terminar el periodo ya pagado; hasta entonces el plan sigue activo. No hacemos reembolsos por periodos parciales, salvo cobros duplicados o erróneos, o cuando la ley lo exija.',
          'Si un cobro no se puede realizar, el plan se mantiene 5 días más mientras se reintenta. Después, la cuenta pasa al plan Básico: los usuarios que excedan su límite quedan en pausa (no pueden iniciar sesión) hasta que se regularice el pago. Ningún dato se borra por falta de pago.',
          'Podemos cambiar los precios avisando con al menos 30 días de anticipación; el nuevo precio se aplica a partir del siguiente periodo.',
          'Si necesitas factura (CFDI), solicítala a nuestro correo con tus datos fiscales dentro del mes del pago.',
        ]} />
      </>,
    },
    {
      id: 'datos', titulo: 'Los datos de la clínica',
      cuerpo: <>
        <P>Todo lo que la clínica captura (pacientes, tutores, expedientes, cobros, inventario) es de la clínica. La clínica es la responsable de esos datos frente a sus clientes y de contar con su consentimiento cuando la ley lo pida.</P>
        <P>{E.nombreComercial} trata esos datos únicamente por cuenta de la clínica y para prestar el servicio: guardarlos, mostrarlos a los usuarios autorizados, respaldarlos y darles soporte. No los vendemos ni los usamos para otros fines. El detalle está en el Aviso de privacidad.</P>
        <P>Hacemos respaldos diarios de la base de datos. Si la clínica deja el servicio, puede pedirnos una copia de sus datos dentro de los 60 días siguientes; pasado ese plazo podemos borrarlos, salvo que la ley nos obligue a conservarlos.</P>
      </>,
    },
    {
      id: 'uso', titulo: 'Uso aceptable',
      cuerpo: <L items={[
        'No uses el servicio para actividades ilegales ni para guardar información que no tengas derecho a tratar.',
        'No intentes acceder a datos de otras clínicas, vulnerar la seguridad del sistema ni sobrecargarlo con procesos automatizados.',
        'No revendas ni sublicencies el acceso sin nuestro permiso por escrito.',
      ]} />,
    },
    {
      id: 'disponibilidad', titulo: 'Disponibilidad y soporte',
      cuerpo: <P>Trabajamos para que {E.producto} esté disponible todo el tiempo, pero puede haber interrupciones por mantenimiento, fallas de proveedores (alojamiento, internet, pagos) o causas fuera de nuestro control. Cuando sea posible avisaremos con anticipación. El soporte se da por correo en días hábiles.</P>,
    },
    {
      id: 'propiedad', titulo: 'Propiedad intelectual',
      cuerpo: <P>{E.producto}, su código, diseño, marca e ilustraciones son de {E.nombreComercial}. El plan contratado da a la clínica un derecho de uso mientras esté vigente; no transfiere ninguna propiedad sobre el software.</P>,
    },
    {
      id: 'responsabilidad', titulo: 'Limitación de responsabilidad',
      cuerpo: <P>En la medida que la ley lo permita, la responsabilidad total de {E.nombreComercial} frente a la clínica por cualquier reclamación relacionada con el servicio se limita al monto que la clínica haya pagado en los 3 meses anteriores al hecho que la origine. No respondemos por daños indirectos, lucro cesante ni por decisiones clínicas tomadas con base en la información del sistema.</P>,
    },
    {
      id: 'terminacion', titulo: 'Terminación',
      cuerpo: <P>La clínica puede dejar de usar el servicio y cancelar su plan en cualquier momento. Podemos suspender o cancelar una cuenta que incumpla estos términos, avisando a la clínica y, cuando el incumplimiento lo permita, dándole oportunidad de corregirlo.</P>,
    },
    {
      id: 'cambios', titulo: 'Cambios a estos términos',
      cuerpo: <P>Si cambiamos estos términos avisaremos por correo o dentro de la aplicación al menos 15 días antes de que entren en vigor. Seguir usando el servicio después de esa fecha implica aceptar la nueva versión.</P>,
    },
    {
      id: 'ley', titulo: 'Ley aplicable',
      cuerpo: <P>Estos términos se rigen por las leyes de los Estados Unidos Mexicanos. Para cualquier controversia, las partes se someten a los tribunales competentes de {E.jurisdiccion}, sin perjuicio de los derechos que las leyes de protección al consumidor otorguen cuando resulten aplicables.</P>,
    },
    {
      id: 'contacto', titulo: 'Contacto',
      cuerpo: <P>Para dudas, aclaraciones de cobro o soporte escríbenos a <Correo />.</P>,
    },
  ];
  return (
    <Documento
      titulo="Términos y condiciones"
      intro={<P>Estas son las reglas para usar {E.producto}. Las escribimos para que se entiendan; si algo no queda claro, pregúntanos antes de registrarte.</P>}
      secciones={secciones}
    />
  );
}

// ── Aviso de privacidad ──────────────────────────────────────
export function Privacidad() {
  const secciones = [
    {
      id: 'responsable', titulo: 'Responsable',
      cuerpo: <P>{E.titular}, con nombre comercial {E.nombreComercial}{E.rfc ? `, RFC ${E.rfc}` : ''} y domicilio en {E.domicilio}, es responsable del tratamiento de los datos personales que se describen en este aviso, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares. Contacto: <Correo />.</P>,
    },
    {
      id: 'datos', titulo: 'Datos que tratamos',
      cuerpo: <>
        <P>De las clínicas y su personal:</P>
        <L items={[
          'Identificación y contacto: nombre, correo electrónico, teléfono, dirección y nombre de la clínica.',
          'De cuenta: rol dentro de la clínica, contraseña (guardada cifrada, nunca en texto legible) y registros de acceso.',
          'De facturación: plan contratado, historial de pagos y, si pides factura, tus datos fiscales.',
        ]} />
        <P>Los datos de tarjeta los recibe y procesa directamente Stripe; {E.nombreComercial} nunca ve ni guarda el número completo de tu tarjeta.</P>
        <P>No solicitamos datos personales sensibles. Los expedientes que se capturan en {E.producto} son de los animales; de sus tutores solo se registran datos de identificación y contacto.</P>
      </>,
    },
    {
      id: 'clinica', titulo: 'Datos que captura la clínica',
      cuerpo: <P>Los datos de tutores, pacientes y expedientes que la clínica registra en {E.producto} los trata la clínica como responsable. {E.nombreComercial} actúa como encargado: los guarda, protege y respalda solo por cuenta de la clínica y para prestar el servicio, sin usarlos para fines propios. Para ejercer tus derechos sobre esos datos, dirígete a tu clínica veterinaria.</P>,
    },
    {
      id: 'finalidades', titulo: 'Para qué usamos tus datos',
      cuerpo: <>
        <P>Finalidades necesarias para el servicio:</P>
        <L items={[
          'Crear y administrar la cuenta de la clínica y de sus usuarios, y permitir el inicio de sesión.',
          'Cobrar el plan contratado, emitir facturas y atender aclaraciones.',
          'Dar soporte, mantener la seguridad del sistema y hacer respaldos.',
          'Cumplir obligaciones legales y fiscales.',
        ]} />
        <P>Finalidad adicional: enviarte avisos sobre funciones nuevas de {E.producto}. Si no quieres recibirlos, escríbenos a <Correo /> y dejaremos de enviarlos; esto no afecta el servicio.</P>
      </>,
    },
    {
      id: 'proveedores', titulo: 'Con quién los compartimos',
      cuerpo: <>
        <P>Para operar {E.producto} usamos proveedores que tratan datos por nuestra cuenta y bajo nuestras instrucciones:</P>
        <L items={[
          'Render (alojamiento del sistema y la base de datos, servidores en Estados Unidos).',
          'Stripe (procesamiento de pagos con tarjeta).',
          'Cloudflare (almacenamiento de respaldos).',
          'Google Fonts (tipografía de la aplicación; recibe la dirección IP del navegador al cargarla).',
        ]} />
        <P>No vendemos ni rentamos datos personales. Solo los entregaríamos a autoridades cuando una ley o una orden competente lo exija.</P>
      </>,
    },
    {
      id: 'arco', titulo: 'Tus derechos (ARCO)',
      cuerpo: <>
        <P>Puedes acceder a tus datos, rectificarlos, cancelarlos u oponerte a su uso, así como revocar tu consentimiento o limitar su uso. Escribe a <Correo /> indicando tu nombre, el derecho que quieres ejercer, los datos involucrados y una identificación oficial. Te responderemos en un máximo de 20 días hábiles.</P>
        <P>Si consideras que tus derechos no fueron atendidos, puedes acudir a la autoridad competente en materia de protección de datos personales.</P>
      </>,
    },
    {
      id: 'tecnologias', titulo: 'Cookies y almacenamiento',
      cuerpo: <P>{E.producto} guarda en tu navegador la sesión iniciada y tus preferencias (como el tema oscuro), y en el celular una copia de la aplicación para que abra más rápido. No usamos cookies de publicidad ni herramientas de rastreo de terceros.</P>,
    },
    {
      id: 'seguridad', titulo: 'Seguridad',
      cuerpo: <P>Usamos conexión cifrada (HTTPS), contraseñas cifradas, accesos por rol dentro de cada clínica, separación de los datos entre clínicas y respaldos diarios. Ningún sistema es infalible; si detectamos un incidente que afecte tus datos, te avisaremos.</P>,
    },
    {
      id: 'cambios', titulo: 'Cambios a este aviso',
      cuerpo: <P>Cualquier cambio a este aviso se publicará en esta página con su fecha de actualización y, si es relevante, te lo avisaremos por correo o dentro de la aplicación.</P>,
    },
  ];
  return (
    <Documento
      titulo="Aviso de privacidad"
      intro={<P>Aquí explicamos qué datos personales tratamos en {E.producto}, para qué y cómo puedes ejercer tus derechos.</P>}
      secciones={secciones}
    />
  );
}
