const { ForbiddenError } = require('../errors/ApiError');

/**
 * Servicio de expedientes clínicos.
 */
class ExpedienteService {
  #expedientes;
  #pacientes;

  constructor({ expedienteRepository, pacienteRepository }) {
    this.#expedientes = expedienteRepository;
    this.#pacientes = pacienteRepository;
  }

  listarPorPaciente(pacienteId, clinicaId) {
    return this.#expedientes.listarPorPaciente(pacienteId, clinicaId);
  }

  /** @returns {Promise<number>} id del expediente abierto */
  async abrir(pacienteId, clinicaId) {
    const pacienteValido = await this.#pacientes.existeEnClinica(pacienteId, clinicaId);
    if (!pacienteValido) throw new ForbiddenError('El paciente no pertenece a esta clínica');
    return this.#expedientes.abrirHoy(clinicaId, pacienteId);
  }

  /**
   * Expediente sobre el que trabajar AHORA: reutiliza el más reciente del
   * paciente y solo abre uno nuevo si no tiene ninguno.
   *
   * Existe para quitar la vuelta larga de "atender": antes había que ir a
   * Pacientes → Expediente → crear expediente si no había → Consultas
   * antes de poder escribir la primera línea. Con esto, la agenda salta
   * directo al formulario.
   *
   * @returns {Promise<{ id: number, creado: boolean }>}
   */
  async abrirOReutilizar(pacienteId, clinicaId) {
    const pacienteValido = await this.#pacientes.existeEnClinica(pacienteId, clinicaId);
    if (!pacienteValido) throw new ForbiddenError('El paciente no pertenece a esta clínica');

    // listarPorPaciente ya ordena por fecha_apertura DESC
    const [masReciente] = await this.#expedientes.listarPorPaciente(pacienteId, clinicaId);
    if (masReciente) return { id: masReciente.id, creado: false };

    const id = await this.#expedientes.abrirHoy(clinicaId, pacienteId);
    return { id, creado: true };
  }
}

module.exports = ExpedienteService;
