const asyncHandler = require('../middleware/asyncHandler');
const { NotFoundError } = require('../errors/ApiError');
const Estetica = require('../domain/Estetica');
const {
  DocumentoPdf, nombreArchivo, fmtDate, fmtEdad, nombreCompleto, estado, C,
} = require('../pdf/ReportePdf');

/**
 * Controlador de reportes PDF (factory con DI).
 * El SQL vive en ReporteRepository; el diseño en pdf/ReportePdf.
 * Aquí solo se decide QUÉ dice cada documento: un resumen con lo
 * importante arriba y el detalle completo abajo.
 */

const DIA = 24 * 60 * 60 * 1000;
const hoy = () => new Date(new Date().toDateString());
const vencida = (fecha) => Boolean(fecha) && new Date(fecha) < hoy();
const proxima = (fecha, dias = 30) => Boolean(fecha) && !vencida(fecha) && new Date(fecha) - hoy() <= dias * DIA;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const contar = (rows, pred) => rows.filter(pred).length;
const ACTIVOS = ['programado', 'en_proceso', 'recuperacion'];

/** "Perro" → "Perros", "Ave" → "Aves", "Reptil" → "Reptiles". */
const pluralEspecie = (e, n) => {
  if (n === 1) return e;
  return /[aeiouáéó]$/i.test(e) ? `${e}s` : `${e}es`;
};

/** Próxima dosis: en rojo si venció, en ámbar si toca en 30 días. */
const celdaProxima = (fecha) => {
  if (!fecha) return '';
  if (vencida(fecha)) return { text: fmtDate(fecha), color: C.alerta, bold: true, sub: 'Vencida', subColor: C.alerta };
  if (proxima(fecha)) return { text: fmtDate(fecha), color: C.espera, bold: true, sub: 'En menos de 30 días', subColor: C.espera };
  return fmtDate(fecha);
};

const celdaTutor = (r) => ({
  text: nombreCompleto(r.tutor_nombre, r.tutor_apellidos),
  sub: r.telefono ? `Tel. ${r.telefono}` : undefined,
});

function crearReportsController({ reporteRepository }) {
  /** Reporte tabular estándar de un módulo. */
  const tabular = ({ tipo, titulo, subtitulo, resumen, columnas, mapear, vacio }) => asyncHandler(async (req, res) => {
    const clinicaId = req.user.clinica_id;
    const [clinica, rows] = await Promise.all([
      reporteRepository.clinica(clinicaId),
      reporteRepository[tipo](clinicaId),
    ]);
    const doc = new DocumentoPdf(res, {
      filename: nombreArchivo(tipo),
      titulo,
      clinica,
      subtitulo: subtitulo(rows),
    });
    try {
      if (rows.length) doc.resumen(resumen(rows));
      doc.tabla(columnas, rows.map(mapear), { vacio });
    } finally {
      doc.terminar();
    }
  });

  return {
    reportePacientes: tabular({
      tipo: 'pacientes',
      titulo: 'Pacientes',
      subtitulo: (rows) => `Listado de ${plural(rows.length, 'paciente registrado', 'pacientes registrados')}, en orden alfabético.`,
      resumen: (rows) => {
        const porEspecie = {};
        rows.forEach((r) => { const e = r.especie || 'Sin especie'; porEspecie[e] = (porEspecie[e] || 0) + 1; });
        const top = Object.entries(porEspecie).sort((a, b) => b[1] - a[1]).slice(0, 3);
        return [
          { valor: rows.length, etiqueta: 'Pacientes en total' },
          ...top.map(([e, n]) => ({ valor: n, etiqueta: pluralEspecie(e, n) })),
        ];
      },
      columnas: [
        { h: 'Paciente', w: 0.24 }, { h: 'Sexo', w: 0.1 }, { h: 'Edad', w: 0.16 },
        { h: 'Tutor', w: 0.32 }, { h: 'Teléfono', w: 0.18 },
      ],
      mapear: (r) => [
        { text: r.nombre, bold: true, sub: [r.especie, r.raza].filter(Boolean).join(', ') },
        r.sexo, fmtEdad(r.fecha_nacimiento),
        { text: nombreCompleto(r.tutor_nombre, r.tutor_apellidos), sub: r.tutor_codigo ? `Código ${r.tutor_codigo}` : undefined },
        r.telefono,
      ],
      vacio: 'Aún no hay pacientes registrados.',
    }),

    reporteTutores: tabular({
      tipo: 'tutores',
      titulo: 'Tutores',
      subtitulo: (rows) => `Listado de ${plural(rows.length, 'tutor registrado', 'tutores registrados')}, con su código y datos de contacto.`,
      resumen: (rows) => {
        const vetados = contar(rows, (r) => r.estatus === 'vetado');
        return [
          { valor: rows.length, etiqueta: 'Tutores en total' },
          { valor: contar(rows, (r) => r.estatus !== 'vetado' && r.estatus !== 'inactivo'), etiqueta: 'Activos' },
          { valor: rows.reduce((s, r) => s + Number(r.total_pacientes || 0), 0), etiqueta: 'Pacientes a su cargo' },
          vetados
            ? { valor: vetados, etiqueta: vetados === 1 ? 'Vetado' : 'Vetados', color: C.alerta }
            : { valor: contar(rows, (r) => r.estatus === 'inactivo'), etiqueta: 'Inactivos' },
        ];
      },
      columnas: [
        { h: 'Código', w: 0.11 }, { h: 'Nombre', w: 0.26 }, { h: 'Teléfono', w: 0.14 },
        { h: 'Correo', w: 0.28 }, { h: 'Pacientes', w: 0.1, align: 'right' }, { h: 'Estatus', w: 0.11 },
      ],
      mapear: (r) => [
        r.codigo ? { text: r.codigo, color: C.marca, pill: true } : '',
        { text: nombreCompleto(r.nombre, r.apellidos), bold: true },
        r.telefono, r.correo, String(r.total_pacientes ?? 0),
        r.estatus === 'vetado'
          ? { text: 'Vetado', color: C.alerta, pill: true }
          : r.estatus === 'inactivo' ? { text: 'Inactivo', color: C.apagado, pill: true } : { text: 'Activo', color: C.ok, pill: true },
      ],
      vacio: 'Aún no hay tutores registrados.',
    }),

    reporteHospitalizaciones: tabular({
      tipo: 'hospitalizaciones',
      titulo: 'Hospitalizaciones',
      subtitulo: (rows) => `${plural(rows.length, 'hospitalización registrada', 'hospitalizaciones registradas')}, de la más reciente a la más antigua.`,
      resumen: (rows) => {
        const internados = contar(rows, (r) => ACTIVOS.includes(r.estado));
        return [
          { valor: rows.length, etiqueta: 'Hospitalizaciones' },
          { valor: internados, etiqueta: 'Internados ahora', color: internados ? C.espera : null },
          { valor: contar(rows, (r) => r.estado === 'alta'), etiqueta: 'Dados de alta' },
        ];
      },
      columnas: [
        { h: 'Paciente', w: 0.17 }, { h: 'Tutor', w: 0.28 }, { h: 'Ingreso', w: 0.15 },
        { h: 'Alta', w: 0.18 }, { h: 'Estado', w: 0.22 },
      ],
      mapear: (r) => [
        { text: r.paciente_nombre, bold: true, sub: r.especie },
        celdaTutor(r),
        fmtDate(r.fecha_ingreso),
        r.fecha_alta ? { text: fmtDate(r.fecha_alta), sub: r.tipo_alta || undefined } : '',
        estado(r.estado),
      ],
      vacio: 'No hay hospitalizaciones registradas.',
    }),

    reporteCirugias: tabular({
      tipo: 'cirugias',
      titulo: 'Cirugías',
      subtitulo: (rows) => `${plural(rows.length, 'cirugía registrada', 'cirugías registradas')}, de la más reciente a la más antigua.`,
      resumen: (rows) => {
        const programadas = contar(rows, (r) => r.estado === 'programado');
        const enCurso = contar(rows, (r) => r.estado === 'en_proceso' || r.estado === 'recuperacion');
        return [
          { valor: rows.length, etiqueta: 'Cirugías' },
          { valor: programadas, etiqueta: 'Programadas', color: programadas ? C.info : null },
          { valor: enCurso, etiqueta: 'En curso o recuperación', color: enCurso ? C.salvia : null },
          { valor: contar(rows, (r) => r.estado === 'alta'), etiqueta: 'Con alta' },
        ];
      },
      columnas: [
        { h: 'Paciente', w: 0.15 }, { h: 'Procedimiento', w: 0.27 }, { h: 'Fecha', w: 0.15 },
        { h: 'Estado', w: 0.17 }, { h: 'Tutor', w: 0.26 },
      ],
      mapear: (r) => [
        { text: r.paciente_nombre, bold: true, sub: r.especie },
        r.procedimiento,
        { text: fmtDate(r.fecha), sub: r.fecha_alta ? `Alta ${fmtDate(r.fecha_alta)}` : undefined },
        estado(r.estado),
        celdaTutor(r),
      ],
      vacio: 'No hay cirugías registradas.',
    }),

    reporteConsultas: tabular({
      tipo: 'consultas',
      titulo: 'Consultas',
      subtitulo: (rows) => `${plural(rows.length, 'consulta registrada', 'consultas registradas')}, de la más reciente a la más antigua.`,
      resumen: (rows) => [
        { valor: rows.length, etiqueta: 'Consultas' },
        { valor: contar(rows, (r) => r.fecha && hoy() - new Date(r.fecha) <= 30 * DIA), etiqueta: 'En los últimos 30 días' },
        { valor: new Set(rows.map((r) => r.paciente_nombre)).size, etiqueta: 'Pacientes atendidos' },
      ],
      columnas: [
        { h: 'Fecha', w: 0.14 }, { h: 'Paciente', w: 0.13 }, { h: 'Motivo', w: 0.26 },
        { h: 'Diagnóstico', w: 0.27 }, { h: 'Veterinario', w: 0.2 },
      ],
      mapear: (r) => [
        fmtDate(r.fecha),
        { text: r.paciente_nombre, bold: true, sub: r.especie },
        r.motivo,
        r.dx_definitivo || r.dx_presuntivo,
        r.veterinario,
      ],
      vacio: 'No hay consultas registradas.',
    }),

    reporteVacunas: tabular({
      tipo: 'vacunas',
      titulo: 'Vacunas aplicadas',
      subtitulo: (rows) => `${plural(rows.length, 'aplicación registrada', 'aplicaciones registradas')}. En rojo, refuerzos vencidos; en ámbar, los de los próximos 30 días.`,
      resumen: (rows) => {
        const vencidas = contar(rows, (r) => vencida(r.proxima_dosis));
        const proximas = contar(rows, (r) => proxima(r.proxima_dosis));
        return [
          { valor: rows.length, etiqueta: 'Aplicaciones' },
          { valor: vencidas, etiqueta: 'Refuerzos vencidos', color: vencidas ? C.alerta : null },
          { valor: proximas, etiqueta: 'Refuerzos en 30 días', color: proximas ? C.espera : null },
        ];
      },
      columnas: [
        { h: 'Paciente', w: 0.12 }, { h: 'Vacuna', w: 0.18 }, { h: 'Aplicación', w: 0.14 },
        { h: 'Próxima dosis', w: 0.15 }, { h: 'Lote', w: 0.15 }, { h: 'Tutor', w: 0.26 },
      ],
      mapear: (r) => [
        { text: r.paciente_nombre, bold: true, sub: r.especie },
        r.nombre, fmtDate(r.fecha_aplicacion), celdaProxima(r.proxima_dosis), r.lote,
        celdaTutor(r),
      ],
      vacio: 'No hay vacunas registradas.',
    }),

    reporteGeneral: asyncHandler(async (req, res) => {
      const clinicaId = req.user.clinica_id;
      const [clinica, s] = await Promise.all([
        reporteRepository.clinica(clinicaId),
        reporteRepository.resumenGeneral(clinicaId),
      ]);
      const n = (v) => Number(v || 0);
      const doc = new DocumentoPdf(res, {
        filename: nombreArchivo('resumen_general'),
        titulo: 'Resumen de la clínica',
        subtitulo: 'Totales registrados en Vai-Vet a la fecha de emisión.',
        clinica,
      });
      try {
        doc.seccion('Requiere atención');
        doc.resumen([
          { valor: n(s.internados_activos), etiqueta: 'Pacientes internados ahora', color: n(s.internados_activos) ? C.espera : null },
          { valor: n(s.vacunas_vencidas), etiqueta: 'Refuerzos de vacuna vencidos', color: n(s.vacunas_vencidas) ? C.alerta : null },
        ], { columnas: 2 });
        doc.seccion('Pacientes y tutores');
        doc.resumen([
          { valor: n(s.pacientes), etiqueta: 'Pacientes' },
          { valor: n(s.tutores), etiqueta: 'Tutores' },
        ], { columnas: 2 });
        doc.seccion('Actividad clínica');
        doc.resumen([
          { valor: n(s.consultas), etiqueta: 'Consultas' },
          { valor: n(s.vacunas), etiqueta: 'Vacunas aplicadas' },
          { valor: n(s.hospitalizaciones), etiqueta: 'Hospitalizaciones' },
          { valor: n(s.cirugias), etiqueta: 'Cirugías' },
        ], { columnas: 4 });
        doc.parrafo('El detalle de cada módulo (paciente por paciente) está en su propio reporte, en la sección Reportes de Vai-Vet.', { color: C.apagado });
      } finally {
        doc.terminar();
      }
    }),

    reporteExpediente: asyncHandler(async (req, res) => {
      const clinicaId = req.user.clinica_id;
      const { paciente_id: pacienteId } = req.params;

      const p = await reporteRepository.fichaPaciente(pacienteId, clinicaId);
      if (!p) throw new NotFoundError('Paciente no encontrado en esta clínica');

      const [clinica, consultas, hospitalizaciones, cirugias, vacunas, estetica] = await Promise.all([
        reporteRepository.clinica(clinicaId),
        reporteRepository.historialConsultas(pacienteId, clinicaId),
        reporteRepository.historialHospitalizaciones(pacienteId, clinicaId),
        reporteRepository.historialCirugias(pacienteId, clinicaId),
        reporteRepository.historialVacunas(pacienteId, clinicaId),
        reporteRepository.historialEstetica(pacienteId, clinicaId),
      ]);

      const episodios = [
        ...hospitalizaciones.map((h) => ({ ...h, tipo: 'Hospitalización' })),
        ...cirugias.map((c) => ({ ...c, tipo: 'Cirugía' })),
      ].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

      // Por vacuna, solo cuenta la aplicación más reciente: si ya se puso el
      // refuerzo, la dosis anterior no está "vencida".
      const ultimaPorVacuna = new Map();
      vacunas.forEach((v) => {
        const clave = String(v.nombre || '').trim().toLowerCase();
        const previa = ultimaPorVacuna.get(clave);
        if (!previa || new Date(v.fecha_aplicacion) > new Date(previa.fecha_aplicacion)) ultimaPorVacuna.set(clave, v);
      });
      const vigentes = [...ultimaPorVacuna.values()];

      const avisos = [
        ...vigentes.filter((v) => vencida(v.proxima_dosis)).map((v) => ({
          titulo: 'Vacuna vencida', color: C.alerta,
          texto: `${v.nombre}: el refuerzo tocaba el ${fmtDate(v.proxima_dosis)}.`,
        })),
        ...vigentes.filter((v) => proxima(v.proxima_dosis)).map((v) => ({
          titulo: 'Refuerzo próximo', color: C.espera,
          texto: `${v.nombre}: toca el ${fmtDate(v.proxima_dosis)}.`,
        })),
        ...episodios.filter((e) => ACTIVOS.includes(e.estado)).map((e) => ({
          titulo: e.tipo === 'Cirugía' ? 'Cirugía en curso' : 'Internado',
          color: C.salvia,
          texto: `${e.tipo === 'Cirugía' ? e.procedimiento : 'Hospitalización'} desde el ${fmtDate(e.fecha)} (${estado(e.estado).text.toLowerCase()}).`,
        })),
        String(p.esquemas_preventivos || '').toLowerCase() === 'incompleto'
          ? { titulo: 'Medicina preventiva', color: C.espera, texto: 'El esquema preventivo está incompleto.' }
          : null,
        ...estetica.filter((e) => e.hallazgos).slice(0, 1).map((e) => ({
          titulo: 'Hallazgo en estética', color: C.alerta,
          texto: `${fmtDate(e.fecha)}: ${e.hallazgos}`,
        })),
      ].filter(Boolean);

      const doc = new DocumentoPdf(res, {
        filename: nombreArchivo('expediente', p.nombre),
        titulo: `Expediente clínico de ${p.nombre}`,
        subtitulo: 'Historial completo del paciente: consultas, internamientos, cirugías, vacunas y estética.',
        clinica,
      });

      try {
        const whatsapp = p.whatsapp && p.whatsapp !== p.telefono ? `WhatsApp ${p.whatsapp}` : null;
        doc.fichaPaciente({
          nombre: p.nombre,
          descripcion: [p.especie, p.raza, p.sexo, p.fecha_nacimiento ? fmtEdad(p.fecha_nacimiento) : null].filter(Boolean).join(', '),
          datos: [
            ['Fecha de nacimiento', p.fecha_nacimiento ? fmtDate(p.fecha_nacimiento) : null],
            ['Esquemas preventivos', p.esquemas_preventivos],
            ['Función zootécnica', p.funcion_zootecnica],
            ['Microchip', p.microchip], ['Tatuaje', p.tatuaje],
          ],
          tutor: {
            nombre: nombreCompleto(p.tutor_nombre, p.tutor_apellidos),
            codigo: p.tutor_codigo,
            contactos: [
              p.telefono && `Tel. ${p.telefono}${p.whatsapp && p.whatsapp === p.telefono ? ' (también WhatsApp)' : ''}`,
              whatsapp, p.correo, p.direccion,
            ],
          },
        });

        doc.avisos(avisos);

        doc.seccion('Consultas', plural(consultas.length, 'registrada', 'registradas'));
        if (!consultas.length) doc.parrafo('Sin consultas registradas.', { color: C.apagado });
        const dx = { destacar: true };
        consultas.forEach((c) => doc.nota(`Consulta del ${fmtDate(c.fecha)}`, c.veterinario ? `Atendió: ${c.veterinario}` : null, [
          ['Motivo', c.motivo, dx],
          ['Anamnesis', c.anamnesis],
          ['Examen físico', c.examen_fisico],
          ['Exámenes sistémicos', c.examenes_sistemicos],
          ['Lista de problemas', c.lista_problemas],
          ['Diagnóstico presuntivo', c.dx_presuntivo, dx],
          ['Abordaje diagnóstico', c.abordaje_dx],
          ['Tratamiento', c.tratamiento],
          ['Tratamiento etiológico', c.tratamiento_etiologico],
          ['Indicaciones', c.indicaciones],
          ['Seguimiento', c.seguimiento_medico],
          ['Resumen', c.resumen],
        ]));

        doc.seccion('Internamientos y cirugías', plural(episodios.length, 'episodio', 'episodios'));
        if (!episodios.length) doc.parrafo('Sin hospitalizaciones ni cirugías registradas.', { color: C.apagado });
        episodios.forEach((e) => {
          const fechas = `${e.tipo === 'Cirugía' ? 'Fecha' : 'Ingreso'} ${fmtDate(e.fecha)}${e.fecha_alta ? `, alta ${fmtDate(e.fecha_alta)}` : ''}`;
          const campos = e.tipo === 'Cirugía'
            ? [
              ['Plan quirúrgico', e.plan_quirurgico],
              ['Notas', e.notas],
              ['Consentimiento', e.consentimiento],
            ]
            : [
              ['Historia clínica', e.historia_clinica],
              ['Abordaje hospitalario', e.abordaje_hospitalario],
              ['Abordaje diagnóstico', e.abordaje_diagnostico],
              ['Tratamiento', e.tratamiento_intrahospitalario],
              ['Seguimiento', e.seguimiento],
              ['Revaloraciones', e.revaloraciones],
              ['Ajuste del plan', e.ajuste_plan_terapeutico],
              ['Plan diagnóstico', e.plan_diagnostico],
              ['Tipo de alta', e.tipo_alta],
            ];
          doc.nota(e.tipo === 'Cirugía' ? `Cirugía: ${e.procedimiento}` : 'Hospitalización', fechas, campos, { estado: estado(e.estado) });
        });

        doc.seccion('Vacunas', plural(vacunas.length, 'aplicada', 'aplicadas'));
        doc.tabla([
          { h: 'Vacuna', w: 0.29 }, { h: 'Aplicación', w: 0.15 }, { h: 'Próxima dosis', w: 0.21 },
          { h: 'Lote', w: 0.15 }, { h: 'Fabricante', w: 0.2 },
        ], vacunas.map((v) => [
          { text: v.nombre, bold: true }, fmtDate(v.fecha_aplicacion),
          ultimaPorVacuna.get(String(v.nombre || '').trim().toLowerCase()) === v ? celdaProxima(v.proxima_dosis) : (v.proxima_dosis ? fmtDate(v.proxima_dosis) : ''),
          v.lote, v.fabricante,
        ]), { vacio: 'Sin vacunas registradas.' });

        // Estética: solo si hubo visitas; los hallazgos del estilista van en rojo
        if (estetica.length) {
          doc.seccion('Estética', plural(estetica.length, 'visita', 'visitas'));
          doc.tabla([
            { h: 'Fecha', w: 0.14 }, { h: 'Servicios', w: 0.3 }, { h: 'Estilista', w: 0.2 }, { h: 'Hallazgos', w: 0.36 },
          ], estetica.map((e) => [
            fmtDate(e.fecha),
            Estetica.leerServicios(e.servicios).map((s) => Estetica.SERVICIOS[s] || s).join(', '),
            e.estilista,
            e.hallazgos ? { text: e.hallazgos, color: C.alerta } : 'Sin hallazgos',
          ]));
        }
      } finally {
        doc.terminar();
      }
    }),
  };
}

module.exports = { crearReportsController };
