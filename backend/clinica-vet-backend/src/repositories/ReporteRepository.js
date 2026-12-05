/**
 * Repositorio de datos para reportes PDF.
 * Solo lectura; todas las queries filtran por clínica.
 *
 * Los reportes por módulo ya no se cortan en 50 filas: el PDF pagina solo,
 * y un "Total registrado" que en realidad era "los últimos 50" mentía.
 */
class ReporteRepository {
  #query;

  constructor({ query }) {
    this.#query = query;
  }

  /** Datos de la clínica para el encabezado de cada documento. */
  async clinica(clinicaId) {
    const rows = await this.#query(
      'SELECT nombre, telefono, direccion, email FROM clinicas WHERE id = ? LIMIT 1',
      [clinicaId]
    );
    return rows[0] ?? null;
  }

  pacientes(clinicaId) {
    return this.#query(
      `SELECT p.nombre, p.especie, p.raza, p.sexo, p.fecha_nacimiento,
              t.nombre AS tutor_nombre, t.apellidos AS tutor_apellidos, t.codigo AS tutor_codigo, t.telefono
       FROM paciente p
       LEFT JOIN tutor t ON p.tutor_id = t.id
       WHERE p.clinica_id = ?
       ORDER BY p.nombre`,
      [clinicaId]
    );
  }

  tutores(clinicaId) {
    return this.#query(
      `SELECT t.codigo, t.nombre, t.apellidos, t.telefono, t.correo, t.estatus,
              COUNT(p.id) AS total_pacientes
       FROM tutor t
       LEFT JOIN paciente p ON p.tutor_id = t.id
       WHERE t.clinica_id = ?
       GROUP BY t.id
       ORDER BY t.nombre, t.apellidos`,
      [clinicaId]
    );
  }

  hospitalizaciones(clinicaId) {
    return this.#query(
      `SELECT h.fecha_ingreso, h.fecha_alta, h.estado, h.tipo_alta,
              p.nombre AS paciente_nombre, p.especie,
              t.nombre AS tutor_nombre, t.apellidos AS tutor_apellidos, t.telefono
       FROM hospitalizacion h
       JOIN expediente e ON h.expediente_id = e.id
       LEFT JOIN paciente p ON e.paciente_id = p.id
       LEFT JOIN tutor t ON p.tutor_id = t.id
       WHERE e.clinica_id = ?
       ORDER BY h.fecha_ingreso DESC`,
      [clinicaId]
    );
  }

  cirugias(clinicaId) {
    return this.#query(
      `SELECT c.fecha, c.procedimiento, c.estado, c.fecha_alta,
              p.nombre AS paciente_nombre, p.especie,
              t.nombre AS tutor_nombre, t.apellidos AS tutor_apellidos, t.telefono
       FROM cirugia c
       JOIN expediente e ON c.expediente_id = e.id
       LEFT JOIN paciente p ON e.paciente_id = p.id
       LEFT JOIN tutor t ON p.tutor_id = t.id
       WHERE e.clinica_id = ?
       ORDER BY c.fecha DESC`,
      [clinicaId]
    );
  }

  consultas(clinicaId) {
    return this.#query(
      `SELECT c.fecha, c.motivo, c.dx_presuntivo, e.dx_definitivo,
              p.nombre AS paciente_nombre, p.especie,
              CONCAT_WS(' ', em.nombre, em.apellidos) AS veterinario
       FROM consulta c
       JOIN expediente e ON c.expediente_id = e.id
       LEFT JOIN paciente p ON e.paciente_id = p.id
       LEFT JOIN empleados em ON c.empleado_id = em.id
       WHERE e.clinica_id = ?
       ORDER BY c.fecha DESC`,
      [clinicaId]
    );
  }

  vacunas(clinicaId) {
    return this.#query(
      `SELECT v.fecha_aplicacion, v.nombre, v.proxima_dosis, v.lote,
              p.nombre AS paciente_nombre, p.especie,
              t.nombre AS tutor_nombre, t.apellidos AS tutor_apellidos, t.telefono
       FROM vacuna v
       JOIN paciente p ON v.paciente_id = p.id
       LEFT JOIN tutor t ON p.tutor_id = t.id
       WHERE p.clinica_id = ?
       ORDER BY v.fecha_aplicacion DESC`,
      [clinicaId]
    );
  }

  async resumenGeneral(clinicaId) {
    const rows = await this.#query(
      `SELECT
         (SELECT COUNT(*) FROM paciente WHERE clinica_id = ?) AS pacientes,
         (SELECT COUNT(*) FROM hospitalizacion h JOIN expediente e ON h.expediente_id = e.id WHERE e.clinica_id = ?) AS hospitalizaciones,
         (SELECT COUNT(*) FROM cirugia c JOIN expediente e ON c.expediente_id = e.id WHERE e.clinica_id = ?) AS cirugias,
         (SELECT COUNT(*) FROM consulta c JOIN expediente e ON c.expediente_id = e.id WHERE e.clinica_id = ?) AS consultas,
         (SELECT COUNT(*) FROM vacuna v JOIN paciente p ON v.paciente_id = p.id WHERE p.clinica_id = ?) AS vacunas,
         (SELECT COUNT(*) FROM tutor WHERE clinica_id = ?) AS tutores,
         (SELECT COUNT(*) FROM hospitalizacion h JOIN expediente e ON h.expediente_id = e.id
            WHERE e.clinica_id = ? AND h.estado IN ('programado','en_proceso','recuperacion')) AS internados_activos,
         (SELECT COUNT(*) FROM vacuna v JOIN paciente p ON v.paciente_id = p.id
            WHERE p.clinica_id = ? AND v.proxima_dosis IS NOT NULL AND v.proxima_dosis < CURDATE()) AS vacunas_vencidas`,
      Array(8).fill(clinicaId)
    );
    return rows[0] ?? {};
  }

  async fichaPaciente(pacienteId, clinicaId) {
    const rows = await this.#query(
      `SELECT p.id, p.nombre, p.especie, p.raza, p.sexo, p.fecha_nacimiento,
              p.funcion_zootecnica, p.tatuaje, p.microchip, p.esquemas_preventivos,
              t.nombre AS tutor_nombre, t.apellidos AS tutor_apellidos, t.codigo AS tutor_codigo,
              t.telefono, t.whatsapp, t.correo, t.direccion
       FROM paciente p
       LEFT JOIN tutor t ON p.tutor_id = t.id
       WHERE p.id = ? AND p.clinica_id = ?
       LIMIT 1`,
      [pacienteId, clinicaId]
    );
    return rows[0] ?? null;
  }

  /** Notas clínicas completas: el expediente impreso debe poder leerse solo. */
  historialConsultas(pacienteId, clinicaId) {
    return this.#query(
      `SELECT c.fecha, c.motivo, c.anamnesis, c.examen_fisico, c.examenes_sistemicos,
              c.lista_problemas, c.dx_presuntivo, c.abordaje_dx, c.tratamiento,
              c.tratamiento_etiologico, c.indicaciones, c.seguimiento_medico, c.resumen,
              CONCAT_WS(' ', em.nombre, em.apellidos) AS veterinario
       FROM consulta c
       JOIN expediente e ON c.expediente_id = e.id
       LEFT JOIN empleados em ON c.empleado_id = em.id
       WHERE e.paciente_id = ? AND e.clinica_id = ?
       ORDER BY c.fecha DESC`,
      [pacienteId, clinicaId]
    );
  }

  /** Hospitalizaciones con sus notas completas. */
  historialHospitalizaciones(pacienteId, clinicaId) {
    return this.#query(
      `SELECT h.fecha_ingreso AS fecha, h.fecha_alta, h.estado, h.tipo_alta,
              h.historia_clinica, h.abordaje_hospitalario, h.abordaje_diagnostico,
              h.tratamiento_intrahospitalario, h.seguimiento, h.revaloraciones,
              h.ajuste_plan_terapeutico, h.plan_diagnostico
       FROM hospitalizacion h JOIN expediente e ON h.expediente_id = e.id
       WHERE e.paciente_id = ? AND e.clinica_id = ?
       ORDER BY h.fecha_ingreso DESC, h.id DESC`,
      [pacienteId, clinicaId]
    );
  }

  /** Cirugías con plan, notas y consentimiento. */
  historialCirugias(pacienteId, clinicaId) {
    return this.#query(
      `SELECT c.fecha, c.fecha_alta, c.estado, c.procedimiento,
              c.plan_quirurgico, c.notas, c.consentimiento
       FROM cirugia c JOIN expediente e ON c.expediente_id = e.id
       WHERE e.paciente_id = ? AND e.clinica_id = ?
       ORDER BY c.fecha DESC, c.id DESC`,
      [pacienteId, clinicaId]
    );
  }

  historialEstetica(pacienteId, clinicaId) {
    return this.#query(
      `SELECT es.fecha, es.servicios, es.estado, es.hallazgos,
              CONCAT_WS(' ', em.nombre, em.apellidos) AS estilista
       FROM estetica es
       LEFT JOIN empleados em ON es.empleado_id = em.id
       WHERE es.paciente_id = ? AND es.clinica_id = ? AND es.estado <> 'cancelado'
       ORDER BY es.fecha DESC, es.id DESC`,
      [pacienteId, clinicaId]
    );
  }

  historialVacunas(pacienteId, clinicaId) {
    return this.#query(
      `SELECT v.nombre, v.fecha_aplicacion, v.proxima_dosis, v.lote, v.fabricante
       FROM vacuna v
       JOIN paciente p ON v.paciente_id = p.id
       WHERE v.paciente_id = ? AND p.clinica_id = ?
       ORDER BY v.fecha_aplicacion DESC`,
      [pacienteId, clinicaId]
    );
  }
}

module.exports = ReporteRepository;
