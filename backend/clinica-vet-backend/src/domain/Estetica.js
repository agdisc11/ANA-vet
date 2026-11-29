const { ValidationError } = require('../errors/ApiError');

/**
 * Entidad de dominio Estetica (módulo de grooming).
 *
 * Una visita de estética: el animal se RECIBE, se trabaja, queda LISTO
 * y se ENTREGA al tutor. Igual que Cita, el ciclo es una máquina de
 * estados: ninguna capa puede saltarse pasos (p. ej. entregar algo que
 * nunca se empezó).
 *
 * Además de lo estético, la visita deja constancia de HALLAZGOS: el
 * estilista es quien más tiempo tiene las manos sobre el animal y suele
 * ser el primero en notar pulgas, heridas, otitis o bultos. Un hallazgo
 * marca la visita para revisión del veterinario.
 */

const ESTADOS = Object.freeze({
  RECIBIDO: 'recibido',
  EN_PROCESO: 'en_proceso',
  LISTO: 'listo',
  ENTREGADO: 'entregado',
  CANCELADO: 'cancelado',
});

const TRANSICIONES = Object.freeze({
  [ESTADOS.RECIBIDO]: [ESTADOS.EN_PROCESO, ESTADOS.CANCELADO],
  [ESTADOS.EN_PROCESO]: [ESTADOS.LISTO, ESTADOS.CANCELADO],
  // Un retoque de último momento regresa el trabajo a proceso
  [ESTADOS.LISTO]: [ESTADOS.ENTREGADO, ESTADOS.EN_PROCESO],
  [ESTADOS.ENTREGADO]: [],
  [ESTADOS.CANCELADO]: [ESTADOS.RECIBIDO],
});

/** Catálogo de servicios: clave estable → nombre visible. */
const SERVICIOS = Object.freeze({
  bano: 'Baño',
  bano_medicado: 'Baño medicado',
  bano_antipulgas: 'Baño antipulgas',
  corte: 'Corte de pelo',
  corte_higienico: 'Corte higiénico',
  deslanado: 'Deslanado',
  cepillado: 'Cepillado',
  unas: 'Corte de uñas',
  oidos: 'Limpieza de oídos',
  glandulas: 'Vaciado de glándulas',
  dental: 'Cepillado dental',
});

const COMPORTAMIENTOS = Object.freeze(['tranquilo', 'nervioso', 'agresivo']);

/** Estados en los que el animal sigue en la clínica. */
const EN_CLINICA = Object.freeze([ESTADOS.RECIBIDO, ESTADOS.EN_PROCESO, ESTADOS.LISTO]);

class Estetica {
  #datos;

  constructor(datos) {
    this.#datos = { ...datos };
  }

  /**
   * Registra el ingreso de un animal (estado inicial: recibido).
   * @throws {ValidationError}
   */
  static crear(dto) {
    const visita = new Estetica({
      paciente_id: dto.paciente_id,
      cita_id: dto.cita_id ?? null,
      empleado_id: dto.empleado_id ?? null,
      fecha: dto.fecha,
      hora_ingreso: dto.hora_ingreso ?? null,
      servicios: Estetica.normalizarServicios(dto.servicios),
      indicaciones: dto.indicaciones ?? null,
      comportamiento: dto.comportamiento ?? null,
      hallazgos: dto.hallazgos ?? null,
      notas: dto.notas ?? null,
      precio: dto.precio ?? null,
      estado: ESTADOS.RECIBIDO,
    });
    visita.#validarInvariantes();
    return visita;
  }

  /** Reconstruye la entidad desde una fila (servicios llega como JSON). */
  static desdeFila(fila) {
    return new Estetica({
      ...fila,
      servicios: Estetica.leerServicios(fila.servicios),
    });
  }

  /** Lista sin repetidos y solo con claves del catálogo. */
  static normalizarServicios(servicios) {
    const lista = Array.isArray(servicios) ? servicios : [];
    return [...new Set(lista.map((s) => String(s).trim()).filter(Boolean))];
  }

  /** Acepta arreglo o texto JSON (como lo guarda la columna). */
  static leerServicios(valor) {
    if (Array.isArray(valor)) return valor;
    if (!valor) return [];
    try {
      const v = JSON.parse(valor);
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }

  #validarInvariantes() {
    const { fecha, servicios, comportamiento, precio } = this.#datos;
    if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(String(fecha).slice(0, 10))) {
      throw new ValidationError('La visita requiere una fecha válida (YYYY-MM-DD)');
    }
    if (!servicios.length) {
      throw new ValidationError('Elige al menos un servicio de estética');
    }
    const desconocidos = servicios.filter((s) => !SERVICIOS[s]);
    if (desconocidos.length) {
      throw new ValidationError(`Servicio no reconocido: ${desconocidos.join(', ')}`);
    }
    if (comportamiento && !COMPORTAMIENTOS.includes(comportamiento)) {
      throw new ValidationError(`comportamiento debe ser uno de: ${COMPORTAMIENTOS.join(', ')}`);
    }
    if (precio !== null && precio !== undefined && (Number.isNaN(Number(precio)) || Number(precio) < 0)) {
      throw new ValidationError('El precio no puede ser negativo');
    }
  }

  get estado() { return this.#datos.estado; }
  get servicios() { return [...this.#datos.servicios]; }

  /** ¿Hay algo que el veterinario deba revisar? */
  get requiereRevision() {
    return Boolean(this.#datos.hallazgos && String(this.#datos.hallazgos).trim());
  }

  esFinal() {
    return (TRANSICIONES[this.estado] ?? []).length === 0;
  }

  /** Los datos se editan mientras el animal siga en la clínica. */
  puedeEditarse() {
    return EN_CLINICA.includes(this.estado);
  }

  puedeTransicionarA(nuevoEstado) {
    return (TRANSICIONES[this.estado] ?? []).includes(nuevoEstado);
  }

  /**
   * Devuelve una NUEVA visita en el estado destino (inmutabilidad).
   * @throws {ValidationError}
   */
  transicionarA(nuevoEstado) {
    if (!this.puedeTransicionarA(nuevoEstado)) {
      throw new ValidationError(
        `Transición inválida: una visita "${this.estado}" no puede pasar a "${nuevoEstado}"`
      );
    }
    return new Estetica({ ...this.#datos, estado: nuevoEstado });
  }

  /** Datos listos para la tabla: servicios como texto JSON. */
  aDatosPersistencia() {
    return { ...this.#datos, servicios: JSON.stringify(this.#datos.servicios) };
  }
}

Estetica.ESTADOS = ESTADOS;
Estetica.TRANSICIONES = TRANSICIONES;
Estetica.SERVICIOS = SERVICIOS;
Estetica.COMPORTAMIENTOS = COMPORTAMIENTOS;
Estetica.EN_CLINICA = EN_CLINICA;

module.exports = Estetica;
