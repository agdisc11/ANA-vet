const Estetica = require('../domain/Estetica');
const Recordatorio = require('../domain/Recordatorio');
const { NotFoundError, ValidationError } = require('../errors/ApiError');

/**
 * Servicio del módulo Estética (grooming).
 *
 * Reglas que garantiza:
 *   - Multi-tenant: paciente, estilista y cita deben ser de la clínica.
 *   - Ciclo de vida: las transiciones las valida la entidad Estetica.
 *   - Lo que sale hacia la vista ya viene listo: servicios como arreglo,
 *     bandera de revisión veterinaria y enlace de WhatsApp para avisar
 *     al tutor que puede pasar por su mascota.
 */
class EsteticaService {
  #visitas;
  #pacientes;
  #empleados;
  #citas;

  constructor({ esteticaRepository, pacienteRepository, empleadoRepository, citaRepository }) {
    this.#visitas = esteticaRepository;
    this.#pacientes = pacienteRepository;
    this.#empleados = empleadoRepository;
    this.#citas = citaRepository;
  }

  /** Catálogo para el formulario: [{ clave, nombre }]. */
  catalogo() {
    return Object.entries(Estetica.SERVICIOS).map(([clave, nombre]) => ({ clave, nombre }));
  }

  async listar(clinicaId, filtros) {
    const filas = await this.#visitas.listar(clinicaId, filtros);
    return filas.map((f) => EsteticaService.presentar(f));
  }

  async obtener(id, clinicaId) {
    const fila = await this.#visitas.obtenerPorId(id, clinicaId);
    if (!fila) throw new NotFoundError('Visita de estética no encontrada');
    return EsteticaService.presentar(fila);
  }

  /** @returns {Promise<number>} id de la visita */
  async registrar(dto, clinicaId) {
    await this.#verificarReferencias(dto, clinicaId);
    const visita = Estetica.crear(dto);
    return this.#visitas.insert(clinicaId, visita.aDatosPersistencia());
  }

  async actualizar(id, dto, clinicaId) {
    const existente = Estetica.desdeFila(await this.#filaOFallar(id, clinicaId));
    if (!existente.puedeEditarse()) {
      throw new ValidationError(`No se puede modificar una visita "${existente.estado}"`);
    }
    await this.#verificarReferencias(dto, clinicaId);
    const nuevos = Estetica.crear(dto).aDatosPersistencia(); // valida
    await this.#visitas.updateById(id, clinicaId, { ...nuevos, estado: existente.estado });
  }

  async cambiarEstado(id, nuevoEstado, clinicaId) {
    const existente = Estetica.desdeFila(await this.#filaOFallar(id, clinicaId));
    const transicionada = existente.transicionarA(nuevoEstado); // lanza si es inválida
    await this.#visitas.updateById(id, clinicaId, { estado: transicionada.estado });
    return transicionada.estado;
  }

  async #filaOFallar(id, clinicaId) {
    const fila = await this.#visitas.obtenerPorId(id, clinicaId);
    if (!fila) throw new NotFoundError('Visita de estética no encontrada');
    return fila;
  }

  async #verificarReferencias(dto, clinicaId) {
    if (!(await this.#pacientes.existeEnClinica(dto.paciente_id, clinicaId))) {
      throw new ValidationError('El paciente indicado no existe en esta clínica');
    }
    if (dto.empleado_id != null && !(await this.#empleados.existeEnClinica(dto.empleado_id, clinicaId))) {
      throw new ValidationError('El estilista indicado no existe en esta clínica');
    }
    if (dto.cita_id != null && !(await this.#citas.existeEnClinica(dto.cita_id, clinicaId))) {
      throw new ValidationError('La cita indicada no existe en esta clínica');
    }
  }

  /** Fila de BD → objeto para la vista. */
  static presentar(fila) {
    const servicios = Estetica.leerServicios(fila.servicios);
    const nombres = servicios.map((s) => Estetica.SERVICIOS[s] || s);
    const visita = Estetica.desdeFila(fila);
    const mensaje =
      `Hola${fila.tutor_nombre ? ` ${fila.tutor_nombre}` : ''}, ${fila.paciente_nombre} ya está listo y puede pasar por él cuando guste. ` +
      `Servicios: ${nombres.join(', ')}.`;
    const telefono = Recordatorio.normalizarTelefono(fila.tutor_whatsapp || fila.tutor_telefono);
    return {
      ...fila,
      servicios,
      servicios_nombres: nombres,
      precio: fila.precio == null ? null : Number(fila.precio),
      requiere_revision: visita.requiereRevision,
      enlace_whatsapp: telefono ? `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje.replace(/\s+/g, ' ').trim())}` : null,
    };
  }
}

module.exports = EsteticaService;
