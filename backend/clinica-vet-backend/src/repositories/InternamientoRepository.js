const EpisodioClinico = require('../domain/EpisodioClinico');

/**
 * Repositorio de INTERNAMIENTOS: modelo de LECTURA unificado sobre
 * `hospitalizacion` y `cirugia`.
 *
 * Las dos tablas se conservan tal cual (cada una guarda campos clínicos
 * propios, y los reportes PDF, recibos y la hoja de tratamiento apuntan
 * a ellas). Lo que se agrega aquí es la vista común que pide la clínica:
 * un solo tablero con los animales internados, sea por hospitalización o
 * por cirugía.
 *
 * Sin clinica_id propio: igual que HospitalizacionRepository y
 * CirugiaRepository, el aislamiento multi-tenant va por JOIN con
 * `expediente`.
 *
 * Seguridad: `tipo` llega desde la URL, así que NUNCA se interpola sin
 * pasar por EpisodioClinico.validarTipo() — esa lista blanca es la que
 * decide el nombre de tabla.
 */

/** Columna que hace de "título" del episodio en el listado, por tipo. */
const TABLAS = Object.freeze({
  [EpisodioClinico.TIPOS.HOSPITALIZACION]: {
    tabla: 'hospitalizacion',
    puente: 'hospitalizacion_empleados',
    columnaPuente: 'hospitalizacion_id',
  },
  [EpisodioClinico.TIPOS.CIRUGIA]: {
    tabla: 'cirugia',
    puente: 'cirugia_empleados',
    columnaPuente: 'cirugia_id',
  },
});

class InternamientoRepository {
  #query;

  constructor({ query }) {
    this.#query = query;
  }

  /**
   * Tablero unificado. Cada fila trae la MISMA forma venga de donde venga:
   *   { tipo, id, expediente_id, paciente_id, paciente_nombre,
   *     paciente_especie, tutor_nombre, tutor_apellidos, titulo, estado,
   *     fecha_inicio, fecha_alta, empleados_nombres }
   *
   * @param {number} clinicaId
   * @param {{ estado?: string|null }} filtros
   */
  listarPorClinica(clinicaId, { estado = null } = {}) {
    // El filtro se aplica en las DOS ramas del UNION (empujarlo a cada
    // SELECT deja que MySQL use idx_hosp_estado / idx_cx_estado; filtrar
    // fuera del UNION obligaría a materializar todo primero).
    const filtroEstado = estado ? 'AND h.estado = ?' : '';
    const filtroEstadoCx = estado ? 'AND c.estado = ?' : '';

    const params = estado
      ? [clinicaId, estado, clinicaId, estado]
      : [clinicaId, clinicaId];

    return this.#query(
      `SELECT * FROM (
         SELECT 'hospitalizacion'                       AS tipo,
                h.id                                    AS id,
                h.expediente_id                         AS expediente_id,
                e.paciente_id                           AS paciente_id,
                p.nombre                                AS paciente_nombre,
                p.especie                               AS paciente_especie,
                t.nombre                                AS tutor_nombre,
                t.apellidos                             AS tutor_apellidos,
                COALESCE(NULLIF(h.tipo_alta, ''), 'Hospitalización') AS titulo,
                h.estado                                AS estado,
                h.fecha_ingreso                         AS fecha_inicio,
                h.fecha_alta                            AS fecha_alta,
                GROUP_CONCAT(DISTINCT CONCAT(emp.nombre, ' ', emp.apellidos)
                             ORDER BY emp.nombre SEPARATOR ', ') AS empleados_nombres
           FROM hospitalizacion h
           JOIN expediente e ON h.expediente_id = e.id
           JOIN paciente   p ON e.paciente_id   = p.id
           JOIN tutor      t ON p.tutor_id      = t.id
           LEFT JOIN hospitalizacion_empleados he ON h.id = he.hospitalizacion_id
           LEFT JOIN empleados emp ON he.empleado_id = emp.id
          WHERE e.clinica_id = ? ${filtroEstado}
          GROUP BY h.id, h.expediente_id, e.paciente_id, p.nombre, p.especie,
                   t.nombre, t.apellidos, h.tipo_alta, h.estado,
                   h.fecha_ingreso, h.fecha_alta

         UNION ALL

         SELECT 'cirugia'                                AS tipo,
                c.id                                     AS id,
                c.expediente_id                          AS expediente_id,
                e.paciente_id                            AS paciente_id,
                p.nombre                                 AS paciente_nombre,
                p.especie                                AS paciente_especie,
                t.nombre                                 AS tutor_nombre,
                t.apellidos                              AS tutor_apellidos,
                COALESCE(NULLIF(c.procedimiento, ''), 'Cirugía') AS titulo,
                c.estado                                 AS estado,
                c.fecha                                  AS fecha_inicio,
                c.fecha_alta                             AS fecha_alta,
                GROUP_CONCAT(DISTINCT CONCAT(emp.nombre, ' ', emp.apellidos)
                             ORDER BY emp.nombre SEPARATOR ', ') AS empleados_nombres
           FROM cirugia c
           JOIN expediente e ON c.expediente_id = e.id
           JOIN paciente   p ON e.paciente_id   = p.id
           JOIN tutor      t ON p.tutor_id      = t.id
           LEFT JOIN cirugia_empleados ce ON c.id = ce.cirugia_id
           LEFT JOIN empleados emp ON ce.empleado_id = emp.id
          WHERE e.clinica_id = ? ${filtroEstadoCx}
          GROUP BY c.id, c.expediente_id, e.paciente_id, p.nombre, p.especie,
                   t.nombre, t.apellidos, c.procedimiento, c.estado,
                   c.fecha, c.fecha_alta
       ) AS episodios
       ORDER BY fecha_inicio DESC, tipo ASC, id DESC`,
      params
    );
  }

  /**
   * Lee un episodio concreto para poder validar su transición.
   * @returns {Promise<object|null>} fila cruda, o null si no es de la clínica
   */
  async obtener(tipo, id, clinicaId) {
    const { tabla } = TABLAS[EpisodioClinico.validarTipo(tipo)];
    const rows = await this.#query(
      `SELECT x.id, x.estado, x.expediente_id, e.paciente_id
         FROM ${tabla} x
         JOIN expediente e ON x.expediente_id = e.id
        WHERE x.id = ? AND e.clinica_id = ?
        LIMIT 1`,
      [id, clinicaId]
    );
    return rows[0] ?? null;
  }

  /**
   * Persiste el estado ya validado por el dominio.
   * `fecha_alta` se sincroniza con el estado: al dar de alta se sella la
   * fecha si no venía, y al reabrir el episodio se limpia — así el
   * listado nunca muestra "dado de alta" sin fecha ni al revés.
   *
   * @returns {Promise<number>} filas afectadas (0 si no es de la clínica)
   */
  async cambiarEstado(tipo, id, clinicaId, estado) {
    const { tabla } = TABLAS[EpisodioClinico.validarTipo(tipo)];
    const esAlta = estado === EpisodioClinico.ESTADOS.ALTA;

    const resultado = await this.#query(
      `UPDATE ${tabla} x
         JOIN expediente e ON x.expediente_id = e.id
          SET x.estado = ?,
              x.fecha_alta = ${esAlta ? 'COALESCE(x.fecha_alta, CURDATE())' : 'NULL'}
        WHERE x.id = ? AND e.clinica_id = ?`,
      [estado, id, clinicaId]
    );
    return resultado.affectedRows;
  }

  /** Conteo por estado para los chips del tablero. */
  async contarPorEstado(clinicaId) {
    const filas = await this.#query(
      `SELECT estado, SUM(total) AS total FROM (
         SELECT h.estado AS estado, COUNT(*) AS total
           FROM hospitalizacion h
           JOIN expediente e ON h.expediente_id = e.id
          WHERE e.clinica_id = ?
          GROUP BY h.estado
         UNION ALL
         SELECT c.estado AS estado, COUNT(*) AS total
           FROM cirugia c
           JOIN expediente e ON c.expediente_id = e.id
          WHERE e.clinica_id = ?
          GROUP BY c.estado
       ) AS conteos
       GROUP BY estado`,
      [clinicaId, clinicaId]
    );

    return filas.reduce((acc, f) => {
      acc[f.estado] = Number(f.total);
      return acc;
    }, {});
  }
}

module.exports = InternamientoRepository;
