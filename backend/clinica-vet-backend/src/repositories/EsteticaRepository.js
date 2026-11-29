const BaseRepository = require('./BaseRepository');

/**
 * Repositorio de visitas de estética. Único lugar con SQL de la tabla
 * `estetica`. Las lecturas traen paciente, tutor (para avisarle por
 * WhatsApp) y estilista.
 */

const BASE_SELECT = `
  SELECT es.*,
    DATE_FORMAT(es.fecha, '%Y-%m-%d') AS fecha,
    TIME_FORMAT(es.hora_ingreso, '%H:%i') AS hora_ingreso,
    p.nombre  AS paciente_nombre,
    p.especie AS paciente_especie,
    p.raza    AS paciente_raza,
    t.id      AS tutor_id,
    CONCAT_WS(' ', t.nombre, t.apellidos) AS tutor_nombre,
    t.telefono AS tutor_telefono,
    t.whatsapp AS tutor_whatsapp,
    CONCAT_WS(' ', e.nombre, e.apellidos) AS empleado_nombre
  FROM estetica es
  JOIN paciente p       ON es.paciente_id = p.id
  LEFT JOIN tutor t     ON p.tutor_id = t.id
  LEFT JOIN empleados e ON es.empleado_id = e.id
`;

class EsteticaRepository extends BaseRepository {
  constructor({ query }) {
    super({
      query,
      tabla: 'estetica',
      columnas: [
        'paciente_id', 'cita_id', 'empleado_id', 'fecha', 'hora_ingreso', 'servicios',
        'indicaciones', 'comportamiento', 'hallazgos', 'notas', 'precio', 'estado',
      ],
    });
  }

  /** Visitas de la clínica con filtros opcionales (rango de fechas, paciente, estado). */
  listar(clinicaId, { desde = null, hasta = null, pacienteId = null, estado = null } = {}) {
    const condiciones = ['es.clinica_id = ?'];
    const params = [clinicaId];
    if (desde) { condiciones.push('es.fecha >= ?'); params.push(desde); }
    if (hasta) { condiciones.push('es.fecha <= ?'); params.push(hasta); }
    if (pacienteId) { condiciones.push('es.paciente_id = ?'); params.push(pacienteId); }
    if (estado) { condiciones.push('es.estado = ?'); params.push(estado); }
    return this.query(
      `${BASE_SELECT} WHERE ${condiciones.join(' AND ')}
       ORDER BY es.fecha DESC, es.hora_ingreso IS NULL, es.hora_ingreso, es.id`,
      params
    );
  }

  async obtenerPorId(id, clinicaId) {
    const rows = await this.query(`${BASE_SELECT} WHERE es.id = ? AND es.clinica_id = ?`, [id, clinicaId]);
    return rows[0] ?? null;
  }
}

module.exports = EsteticaRepository;
