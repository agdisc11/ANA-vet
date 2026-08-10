const BaseRepository = require('./BaseRepository');
const Cita = require('../domain/Cita');

/**
 * Repositorio de citas. Único lugar con SQL de la tabla `cita`.
 * Las lecturas enriquecen con paciente, tutor (para recordatorios
 * por WhatsApp) y veterinario asignado.
 */

const BASE_SELECT = `
  SELECT c.*,
    DATE_FORMAT(c.fecha, '%Y-%m-%d') AS fecha,
    p.nombre  AS paciente_nombre,
    p.especie AS paciente_especie,
    p.raza    AS paciente_raza,
    t.id      AS tutor_id,
    CONCAT(t.nombre, ' ', t.apellidos) AS tutor_nombre,
    t.telefono AS tutor_telefono,
    t.whatsapp AS tutor_whatsapp,
    CONCAT(e.nombre, ' ', e.apellidos) AS empleado_nombre
  FROM cita c
  JOIN paciente p  ON c.paciente_id = p.id
  LEFT JOIN tutor t     ON p.tutor_id = t.id
  LEFT JOIN empleados e ON c.empleado_id = e.id
`;

const COLUMNAS_CITA = [
  'paciente_id', 'empleado_id', 'fecha', 'hora_inicio',
  'duracion_min', 'tipo', 'motivo', 'notas', 'estado',
];

class CitaRepository extends BaseRepository {
  #withTransaction;

  constructor({ query, withTransaction }) {
    super({ query, tabla: 'cita', columnas: COLUMNAS_CITA });
    this.#withTransaction = withTransaction;
  }

  /** Citas de la clínica en [desde, hasta], con filtros opcionales. */
  async listarPorRango(clinicaId, { desde, hasta, empleadoId = null, estado = null, tipo = null }) {
    const condiciones = ['c.clinica_id = ?', 'c.fecha BETWEEN ? AND ?'];
    const params = [clinicaId, desde, hasta];

    if (empleadoId) {
      condiciones.push('c.empleado_id = ?');
      params.push(empleadoId);
    }
    if (estado) {
      condiciones.push('c.estado = ?');
      params.push(estado);
    }
    if (tipo) {
      condiciones.push('c.tipo = ?');
      params.push(tipo);
    }

    return this.query(
      `${BASE_SELECT} WHERE ${condiciones.join(' AND ')} ORDER BY c.fecha, c.hora_inicio`,
      params
    );
  }

  async obtenerPorId(id, clinicaId) {
    const rows = await this.query(
      `${BASE_SELECT} WHERE c.id = ? AND c.clinica_id = ?`,
      [id, clinicaId]
    );
    return rows[0] ?? null;
  }

  /**
   * Primera cita ACTIVA del mismo veterinario que se traslape con
   * [horaInicio, horaFin) en esa fecha, o null. `excluirId` omite la
   * propia cita al editar.
   *
   * @param {object} [opciones]
   * @param {Function} [opciones.ejecutor] query de una transacción en curso
   * @param {boolean}  [opciones.bloquear] añade FOR UPDATE
   *
   * ── Por qué existe `bloquear` ───────────────────────────────
   * Comprobar y luego insertar es una condición de carrera clásica: dos
   * recepcionistas agendando a la vez pasan ambas la comprobación (aún
   * no existe la cita de la otra) y acaban creando dos citas encimadas.
   *
   * FOR UPDATE dentro de una transacción lo cierra: InnoDB toma
   * next-key locks sobre el rango recorrido del índice
   * (empleado_id, fecha), así que la segunda transacción se BLOQUEA
   * hasta que la primera confirme, y entonces sí ve su cita y detecta
   * el choque. Se bloquea el rango del veterinario y del día, no la
   * tabla: dos citas de veterinarios distintos no se estorban.
   *
   * Sin LIMIT 1 a propósito: con LIMIT el motor puede detener el
   * recorrido antes y dejar sin bloquear parte del rango, que es justo
   * el hueco por donde se colaría la cita concurrente.
   */
  async buscarTraslape(
    clinicaId,
    { empleadoId, fecha, horaInicio, horaFin, excluirId = null },
    { ejecutor, bloquear = false } = {}
  ) {
    const query = ejecutor ?? this.query;
    const marcadoresActivos = Cita.ESTADOS_ACTIVOS.map(() => '?').join(', ');

    // Sin JOIN cuando se bloquea: no tiene sentido bloquear filas de
    // `paciente`, que no participan en la regla de traslape.
    const rows = await query(
      `SELECT c.id, c.hora_inicio, c.duracion_min, c.paciente_id
       FROM cita c
       WHERE c.clinica_id = ?
         AND c.empleado_id = ?
         AND c.fecha = ?
         AND c.estado IN (${marcadoresActivos})
         AND c.id != ?
         AND NOT (
           ADDTIME(c.hora_inicio, SEC_TO_TIME(c.duracion_min * 60)) <= ?
           OR c.hora_inicio >= ?
         )
       ${bloquear ? 'FOR UPDATE' : 'LIMIT 1'}`,
      [clinicaId, empleadoId, fecha, ...Cita.ESTADOS_ACTIVOS, excluirId ?? -1, horaInicio, horaFin]
    );

    const choque = rows[0];
    if (!choque) return null;

    // El nombre del paciente solo se necesita para el mensaje de error
    const [paciente] = await query('SELECT nombre FROM paciente WHERE id = ?', [choque.paciente_id]);
    return { ...choque, paciente_nombre: paciente?.nombre ?? 'otro paciente' };
  }

  /**
   * Ejecuta `trabajo({ query })` dentro de una transacción.
   * Se expone desde el repositorio para que el servicio pueda hacer
   * atómicas varias operaciones sin conocer el driver de la base (DIP).
   */
  enTransaccion(trabajo) {
    return this.#withTransaction(trabajo);
  }
}

module.exports = CitaRepository;
