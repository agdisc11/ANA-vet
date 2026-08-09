const { ValidationError } = require('../errors/ApiError');

/**
 * Entidad de dominio EpisodioClinico (módulo Internamiento).
 *
 * Hospitalización y cirugía son, para la clínica, el MISMO episodio del
 * animal: entra programado, pasa a proceso, se recupera y se le da de
 * alta. Esta entidad es el vocabulario compartido por las dos tablas
 * (`hospitalizacion` y `cirugia`), que se conservan separadas porque
 * cada una guarda campos clínicos propios.
 *
 * Modela el ciclo de vida como MÁQUINA DE ESTADOS, igual que Cita: la
 * transición se valida aquí, así que ninguna capa superior puede dejar
 * un episodio en un estado imposible.
 *
 * OCP: agregar un estado nuevo = agregar una entrada a TRANSICIONES; el
 * repositorio, el servicio y las rutas no cambian.
 */

const ESTADOS = Object.freeze({
  PROGRAMADO: 'programado',
  EN_PROCESO: 'en_proceso',
  RECUPERACION: 'recuperacion',
  ALTA: 'alta',
  CANCELADO: 'cancelado',
});

const TRANSICIONES = Object.freeze({
  [ESTADOS.PROGRAMADO]: [ESTADOS.EN_PROCESO, ESTADOS.CANCELADO],
  [ESTADOS.EN_PROCESO]: [ESTADOS.RECUPERACION, ESTADOS.ALTA, ESTADOS.CANCELADO],
  // Una recaída regresa al animal a proceso: recuperación no es terminal.
  [ESTADOS.RECUPERACION]: [ESTADOS.ALTA, ESTADOS.EN_PROCESO, ESTADOS.CANCELADO],
  [ESTADOS.ALTA]: [],
  // Reactivar un episodio cancelado lo devuelve al inicio del ciclo.
  [ESTADOS.CANCELADO]: [ESTADOS.PROGRAMADO],
});

/**
 * Estados en los que el animal SIGUE bajo cuidado de la clínica.
 * Es lo que el tablero muestra por defecto y lo que el dashboard cuenta
 * como "internados ahora".
 */
const ESTADOS_ACTIVOS = Object.freeze([
  ESTADOS.PROGRAMADO, ESTADOS.EN_PROCESO, ESTADOS.RECUPERACION,
]);

/**
 * Tipos de episodio y la tabla que los respalda.
 * Es también la LISTA BLANCA de nombres de tabla: el `tipo` llega en la
 * URL y jamás debe interpolarse en el SQL sin pasar por aquí.
 */
const TIPOS = Object.freeze({
  HOSPITALIZACION: 'hospitalizacion',
  CIRUGIA: 'cirugia',
});

class EpisodioClinico {
  #datos;

  constructor(datos) {
    this.#datos = { ...datos };
  }

  /** Reconstruye la entidad desde una fila de la base de datos. */
  static desdeFila(fila) {
    return new EpisodioClinico({
      ...fila,
      estado: EpisodioClinico.normalizarEstado(fila.estado),
    });
  }

  /**
   * Tolera filas anteriores a la migración (estado NULL o vacío):
   * se asumen en proceso, que es donde vivían antes de tener columna.
   */
  static normalizarEstado(estado) {
    const valor = String(estado ?? '').trim();
    return EpisodioClinico.esEstadoValido(valor) ? valor : ESTADOS.EN_PROCESO;
  }

  static esEstadoValido(estado) {
    return Object.values(ESTADOS).includes(estado);
  }

  static esTipoValido(tipo) {
    return Object.values(TIPOS).includes(tipo);
  }

  /**
   * Valida que `tipo` sea uno de los dos conocidos.
   * @throws {ValidationError}
   * @returns {string} el tipo, ya seguro para construir SQL
   */
  static validarTipo(tipo) {
    if (!EpisodioClinico.esTipoValido(tipo)) {
      throw new ValidationError(
        `Tipo de internamiento inválido: "${tipo}". Debe ser uno de: ${Object.values(TIPOS).join(', ')}`
      );
    }
    return tipo;
  }

  get id() { return this.#datos.id; }
  get tipo() { return this.#datos.tipo; }
  get estado() { return this.#datos.estado; }

  esFinal() {
    return (TRANSICIONES[this.estado] ?? []).length === 0;
  }

  /** ¿El animal sigue bajo cuidado de la clínica? */
  estaActivo() {
    return ESTADOS_ACTIVOS.includes(this.estado);
  }

  puedeTransicionarA(nuevoEstado) {
    return (TRANSICIONES[this.estado] ?? []).includes(nuevoEstado);
  }

  /** Transiciones disponibles desde el estado actual (las pinta la UI). */
  transicionesDisponibles() {
    return [...(TRANSICIONES[this.estado] ?? [])];
  }

  /**
   * Devuelve un NUEVO episodio en el estado destino (inmutabilidad).
   * @throws {ValidationError} si la transición no está permitida
   */
  transicionarA(nuevoEstado) {
    if (!EpisodioClinico.esEstadoValido(nuevoEstado)) {
      throw new ValidationError(
        `Estado inválido: "${nuevoEstado}". Debe ser uno de: ${Object.values(ESTADOS).join(', ')}`
      );
    }
    if (!this.puedeTransicionarA(nuevoEstado)) {
      throw new ValidationError(
        `Transición inválida: un internamiento "${this.estado}" no puede pasar a "${nuevoEstado}"`
      );
    }
    return new EpisodioClinico({ ...this.#datos, estado: nuevoEstado });
  }

  aDatosPersistencia() {
    return { ...this.#datos };
  }
}

EpisodioClinico.ESTADOS = ESTADOS;
EpisodioClinico.TRANSICIONES = TRANSICIONES;
EpisodioClinico.ESTADOS_ACTIVOS = ESTADOS_ACTIVOS;
EpisodioClinico.TIPOS = TIPOS;

module.exports = EpisodioClinico;
