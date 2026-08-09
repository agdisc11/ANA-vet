const { NotFoundError } = require('../errors/ApiError');
const EpisodioClinico = require('../domain/EpisodioClinico');

/**
 * Servicio de internamientos (hospitalización + cirugía unificadas).
 *
 * Toda la regla de negocio del cambio de estado vive en la entidad
 * EpisodioClinico: aquí solo se resuelve la pertenencia a la clínica, se
 * reconstruye el episodio y se le pide la transición. Si es inválida, la
 * entidad lanza ValidationError (→ 400) antes de tocar la base.
 */
class InternamientoService {
  #internamientos;

  constructor({ internamientoRepository }) {
    this.#internamientos = internamientoRepository;
  }

  /**
   * Tablero unificado. Un `estado` desconocido se ignora en vez de
   * devolver una lista vacía sin explicación (el filtro viene de la UI).
   */
  listar(clinicaId, { estado = null } = {}) {
    const filtro = EpisodioClinico.esEstadoValido(estado) ? estado : null;
    return this.#internamientos.listarPorClinica(clinicaId, { estado: filtro });
  }

  contarPorEstado(clinicaId) {
    return this.#internamientos.contarPorEstado(clinicaId);
  }

  /**
   * Mueve el episodio a `nuevoEstado` validando la máquina de estados.
   * @returns {Promise<{ id: number, tipo: string, estado: string }>}
   * @throws {NotFoundError} si el episodio no es de esta clínica
   * @throws {ValidationError} si la transición no está permitida
   */
  async cambiarEstado(tipo, id, clinicaId, nuevoEstado) {
    EpisodioClinico.validarTipo(tipo);

    const fila = await this.#internamientos.obtener(tipo, id, clinicaId);
    if (!fila) {
      throw new NotFoundError('Internamiento no encontrado o no pertenece a esta clínica');
    }

    const episodio = EpisodioClinico.desdeFila({ ...fila, tipo });
    const siguiente = episodio.transicionarA(nuevoEstado);

    await this.#internamientos.cambiarEstado(tipo, id, clinicaId, siguiente.estado);

    return { id: Number(id), tipo, estado: siguiente.estado };
  }
}

module.exports = InternamientoService;
