const Tutor = require('../domain/Tutor');
const { NotFoundError } = require('../errors/ApiError');

/**
 * Servicio de tutores: reglas de negocio y orquestación.
 *
 * La baja es LÓGICA (estatus 'inactivo') para conservar el historial
 * clínico de sus pacientes; 'vetado' marca tutores a los que la clínica
 * decidió no dar servicio.
 */
class TutorService {
  #tutores;

  constructor({ tutorRepository }) {
    this.#tutores = tutorRepository;
  }

  listar(clinicaId) {
    return this.#tutores.listarPorClinica(clinicaId);
  }

  /** @returns {Promise<{id: number, codigo: string}>} */
  async crear(dto, clinicaId) {
    const tutor = Tutor.crear(dto);
    const datos = tutor.aDatosPersistencia();
    const numero = await this.#tutores.siguienteNumero(clinicaId);
    const codigo = TutorService.generarCodigo(datos.nombre, datos.apellidos, numero);
    const id = await this.#tutores.insert(clinicaId, {
      ...tutor.aDatosPersistencia(),
      codigo,
    });
    return { id, codigo };
  }

  async actualizar(id, dto, clinicaId) {
    const tutor = Tutor.crear(dto);
    const afectadas = await this.#tutores.updateById(id, clinicaId, tutor.aDatosPersistencia());
    if (afectadas === 0) throw new NotFoundError('Tutor no encontrado');
  }

  async darDeBaja(id, clinicaId) {
    const afectadas = await this.#tutores.updateById(id, clinicaId, {
      estatus: Tutor.ESTATUS.INACTIVO,
    });
    if (afectadas === 0) throw new NotFoundError('Tutor no encontrado.');
  }

  async vetar(id, clinicaId) {
    const afectadas = await this.#tutores.updateById(id, clinicaId, {
      estatus: Tutor.ESTATUS.VETADO,
      vetado: 1,
    });
    if (afectadas === 0) throw new NotFoundError('Tutor no encontrado.');
  }

  /**
   * Código fácil de recordar: inicial del nombre + inicial del primer
   * apellido + número consecutivo de la clínica. "Miguel Herrera", 27 → MH-27.
   * El número es único en la clínica, así que el código también lo es.
   */
  static generarCodigo(nombre, apellidos, numero) {
    const inicial = (texto) => {
      const letra = String(texto ?? '')
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .match(/[a-z]/i);
      return letra ? letra[0].toUpperCase() : 'X';
    };
    return `${inicial(nombre)}${inicial(apellidos)}-${numero}`;
  }
}

module.exports = TutorService;
