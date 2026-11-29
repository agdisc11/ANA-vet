const asyncHandler = require('../middleware/asyncHandler');
const { NotFoundError } = require('../errors/ApiError');
const Estetica = require('../domain/Estetica');
const {
  DocumentoPdf, nombreArchivo, fmtDate, fmtEdad, fmtFechaLarga, nombreCompleto, estado, C,
} = require('../pdf/ReportePdf');

/**
 * Controlador de reportes PDF (factory con DI).
 * El SQL vive en ReporteRepository; el diseño en pdf/ReportePdf.
 * Aquí solo se decide QUÉ dice cada documento.
 */
function crearReportsController({ reporteRepository }) {
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const generado = () => {
    const d = new Date();
    return `generado el ${fmtFechaLarga(d)} a las ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const vencida = (fecha) => fecha && new Date(fecha) < new Date(new Date().toDateString());

  /** Reporte tabular estándar de un módulo. */
  const tabular = (tipo, titulo, contar, columnas, mapear, vacio) => asyncHandler(async (req, res) => {
    const clinicaId = req.user.clinica_id;
    const [clinica, rows] = await Promise.all([
      reporteRepository.clinica(clinicaId),
      reporteRepository[tipo](clinicaId),
    ]);
    const doc = new DocumentoPdf(res, {
      filename: nombreArchivo(tipo),
      titulo,
      clinica,
      subtitulo: `${contar(rows.length)}, ${generado()}`,
    });
    try {
      doc.tabla(columnas, rows.map(mapear), { vacio });
    } finally {
      doc.terminar();
    }
  });

  return {
    reportePacientes: tabular(
      'pacientes', 'Pacientes', (n) => plural(n, 'paciente registrado', 'pacientes registrados'),
      [
        { h: 'Paciente', w: 0.15 }, { h: 'Especie', w: 0.1 }, { h: 'Raza', w: 0.15 }, { h: 'Sexo', w: 0.09 },
        { h: 'Edad', w: 0.13 }, { h: 'Tutor', w: 0.24 }, { h: 'Teléfono', w: 0.14 },
      ],
      (r) => [
        { text: r.nombre, bold: true }, r.especie, r.raza, r.sexo, fmtEdad(r.fecha_nacimiento),
        nombreCompleto(r.tutor_nombre, r.tutor_apellidos), r.telefono,
      ],
      'Aún no hay pacientes registrados.'
    ),

    reporteTutores: tabular(
      'tutores', 'Tutores', (n) => plural(n, 'tutor registrado', 'tutores registrados'),
      [
        { h: 'Código', w: 0.12 }, { h: 'Nombre', w: 0.27 }, { h: 'Teléfono', w: 0.14 },
        { h: 'Correo', w: 0.26 }, { h: 'Pacientes', w: 0.1, align: 'right' }, { h: 'Estatus', w: 0.11 },
      ],
      (r) => [
        { text: r.codigo, color: C.apagado }, { text: nombreCompleto(r.nombre, r.apellidos), bold: true },
        r.telefono, r.correo, String(r.total_pacientes ?? 0),
        r.estatus === 'vetado'
          ? { text: 'Vetado', color: C.alerta, bold: true }
          : r.estatus === 'inactivo' ? { text: 'Inactivo', color: C.apagado } : { text: 'Activo', color: C.ok },
      ],
      'Aún no hay tutores registrados.'
    ),

    reporteHospitalizaciones: tabular(
      'hospitalizaciones', 'Hospitalizaciones', (n) => plural(n, 'hospitalización', 'hospitalizaciones'),
      [
        { h: 'Paciente', w: 0.18 }, { h: 'Tutor', w: 0.28 }, { h: 'Ingreso', w: 0.15 },
        { h: 'Alta', w: 0.15 }, { h: 'Estado', w: 0.24 },
      ],
      (r) => [
        { text: r.paciente_nombre, bold: true }, nombreCompleto(r.tutor_nombre, r.tutor_apellidos),
        fmtDate(r.fecha_ingreso), r.fecha_alta ? fmtDate(r.fecha_alta) : '', estado(r.estado),
      ],
      'No hay hospitalizaciones registradas.'
    ),

    reporteCirugias: tabular(
      'cirugias', 'Cirugías', (n) => plural(n, 'cirugía', 'cirugías'),
      [
        { h: 'Paciente', w: 0.15 }, { h: 'Procedimiento', w: 0.32 }, { h: 'Fecha', w: 0.13 },
        { h: 'Estado', w: 0.15 }, { h: 'Tutor', w: 0.25 },
      ],
      (r) => [
        { text: r.paciente_nombre, bold: true }, r.procedimiento, fmtDate(r.fecha),
        estado(r.estado), nombreCompleto(r.tutor_nombre, r.tutor_apellidos),
      ],
      'No hay cirugías registradas.'
    ),

    reporteConsultas: tabular(
      'consultas', 'Consultas', (n) => plural(n, 'consulta', 'consultas'),
      [
        { h: 'Fecha', w: 0.13 }, { h: 'Paciente', w: 0.13 }, { h: 'Motivo', w: 0.26 },
        { h: 'Diagnóstico', w: 0.27 }, { h: 'Veterinario', w: 0.21 },
      ],
      (r) => [
        fmtDate(r.fecha), { text: r.paciente_nombre, bold: true }, r.motivo,
        r.dx_definitivo || r.dx_presuntivo, r.veterinario,
      ],
      'No hay consultas registradas.'
    ),

    reporteVacunas: tabular(
      'vacunas', 'Vacunas aplicadas', (n) => plural(n, 'aplicación', 'aplicaciones'),
      [
        { h: 'Paciente', w: 0.12 }, { h: 'Vacuna', w: 0.21 }, { h: 'Aplicación', w: 0.13 },
        { h: 'Próxima dosis', w: 0.15 }, { h: 'Lote', w: 0.15 }, { h: 'Tutor', w: 0.24 },
      ],
      (r) => [
        { text: r.paciente_nombre, bold: true }, r.nombre, fmtDate(r.fecha_aplicacion),
        r.proxima_dosis
          ? { text: fmtDate(r.proxima_dosis), color: vencida(r.proxima_dosis) ? C.alerta : C.tinta, bold: vencida(r.proxima_dosis) }
          : '',
        r.lote, nombreCompleto(r.tutor_nombre, r.tutor_apellidos),
      ],
      'No hay vacunas registradas.'
    ),

    reporteGeneral: asyncHandler(async (req, res) => {
      const clinicaId = req.user.clinica_id;
      const [clinica, s] = await Promise.all([
        reporteRepository.clinica(clinicaId),
        reporteRepository.resumenGeneral(clinicaId),
      ]);
      const doc = new DocumentoPdf(res, { filename: nombreArchivo('resumen_general'), titulo: 'Resumen de la clínica', clinica });
      try {
        doc.seccion('Registros totales');
        doc.cifras([
          ['Pacientes', s.pacientes], ['Tutores', s.tutores], ['Consultas', s.consultas], ['Vacunas aplicadas', s.vacunas],
          ['Hospitalizaciones', s.hospitalizaciones], ['Cirugías', s.cirugias],
          ['Internados ahora', s.internados_activos, Number(s.internados_activos) > 0 ? C.espera : null],
          ['Vacunas vencidas', s.vacunas_vencidas, Number(s.vacunas_vencidas) > 0 ? C.alerta : null],
        ], 4);
        doc.parrafo('Cada módulo tiene su propio reporte con el detalle por paciente. Descárgalos desde la sección Reportes de Vai-Vet.', { color: C.apagado });
      } finally {
        doc.terminar();
      }
    }),

    reporteExpediente: asyncHandler(async (req, res) => {
      const clinicaId = req.user.clinica_id;
      const { paciente_id: pacienteId } = req.params;

      const p = await reporteRepository.fichaPaciente(pacienteId, clinicaId);
      if (!p) throw new NotFoundError('Paciente no encontrado en esta clínica');

      const [clinica, consultas, internamientos, vacunas, estetica] = await Promise.all([
        reporteRepository.clinica(clinicaId),
        reporteRepository.historialConsultas(pacienteId, clinicaId),
        reporteRepository.historialInternamientos(pacienteId, clinicaId),
        reporteRepository.historialVacunas(pacienteId, clinicaId),
        reporteRepository.historialEstetica(pacienteId, clinicaId),
      ]);

      const doc = new DocumentoPdf(res, {
        filename: nombreArchivo('expediente', p.nombre),
        titulo: `Expediente clínico de ${p.nombre}`,
        clinica,
      });

      try {
        doc.seccion('Paciente');
        doc.datos([
          ['Nombre', p.nombre], ['Especie', p.especie], ['Raza', p.raza],
          ['Sexo', p.sexo], ['Edad', fmtEdad(p.fecha_nacimiento)], ['Fecha de nacimiento', p.fecha_nacimiento ? fmtDate(p.fecha_nacimiento) : null],
          ['Función zootécnica', p.funcion_zootecnica], ['Esquemas preventivos', p.esquemas_preventivos],
          ['Microchip', p.microchip], ['Tatuaje', p.tatuaje],
        ]);

        doc.seccion('Tutor');
        doc.datos([
          ['Nombre', nombreCompleto(p.tutor_nombre, p.tutor_apellidos)], ['Teléfono', p.telefono], ['WhatsApp', p.whatsapp],
          ['Correo', p.correo], ['Dirección', p.direccion],
        ]);

        doc.seccion('Consultas', plural(consultas.length, 'registrada', 'registradas'));
        if (!consultas.length) doc.parrafo('Sin consultas registradas.', { color: C.apagado });
        consultas.forEach((c) => doc.nota(fmtDate(c.fecha), c.veterinario, [
          ['Motivo', c.motivo], ['Anamnesis', c.anamnesis], ['Examen físico', c.examen_fisico],
          ['Diagnóstico presuntivo', c.dx_presuntivo], ['Tratamiento', c.tratamiento],
          ['Indicaciones', c.indicaciones], ['Seguimiento', c.seguimiento_medico],
        ]));

        doc.seccion('Internamiento y cirugías', plural(internamientos.length, 'episodio', 'episodios'));
        doc.tabla([
          { h: 'Tipo', w: 0.17 }, { h: 'Descripción', w: 0.37 }, { h: 'Ingreso', w: 0.14 },
          { h: 'Alta', w: 0.14 }, { h: 'Estado', w: 0.18 },
        ], internamientos.map((i) => [
          { text: i.tipo, bold: true }, i.descripcion, fmtDate(i.fecha), i.fecha_alta ? fmtDate(i.fecha_alta) : '', estado(i.estado),
        ]), { vacio: 'Sin hospitalizaciones ni cirugías registradas.' });

        doc.seccion('Vacunas', plural(vacunas.length, 'aplicada', 'aplicadas'));
        doc.tabla([
          { h: 'Vacuna', w: 0.3 }, { h: 'Aplicación', w: 0.16 }, { h: 'Próxima dosis', w: 0.17 },
          { h: 'Lote', w: 0.15 }, { h: 'Fabricante', w: 0.22 },
        ], vacunas.map((v) => [
          { text: v.nombre, bold: true }, fmtDate(v.fecha_aplicacion),
          v.proxima_dosis
            ? { text: fmtDate(v.proxima_dosis), color: vencida(v.proxima_dosis) ? C.alerta : C.tinta, bold: vencida(v.proxima_dosis) }
            : '',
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
            e.hallazgos ? { text: e.hallazgos, color: C.alerta } : '',
          ]));
        }
      } finally {
        doc.terminar();
      }
    }),
  };
}

module.exports = { crearReportsController };
