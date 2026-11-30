const { ValidationError, ConflictError } = require('../errors/ApiError');

/**
 * Versión vigente de los Términos y del Aviso de privacidad. Debe ser
 * la misma que VERSION_LEGAL del frontend (src/legal/empresa.js): se
 * guarda en cada clínica como constancia de qué texto aceptó.
 */
const VERSION_TERMINOS = '2026-11-30';

/**
 * Entidad de dominio Clinica (el tenant del sistema).
 *
 * ROLES_DEFAULT es la única definición de los roles que se siembran al
 * registrar una clínica. El RBAC (src/auth/permisos.js) autoriza por estos
 * NOMBRES, por lo que cambiarlos aquí implica actualizar aquel mapa.
 */
const ROLES_DEFAULT = Object.freeze([
  Object.freeze({ nombre: 'Administrador', descripcion: 'Acceso total: gestión de empleados, reportes y configuración' }),
  Object.freeze({ nombre: 'Veterinario', descripcion: 'Acceso a expedientes, consultas, cirugías y hospitalizaciones' }),
  Object.freeze({ nombre: 'Recepcionista', descripcion: 'Registro de tutores, pacientes y citas' }),
  Object.freeze({ nombre: 'Auxiliar', descripcion: 'Apoyo en consultas y hospitalización, sin acceso a reportes' }),
  Object.freeze({ nombre: 'Estilista', descripcion: 'Estética y grooming: baño, corte y entrega al tutor' }),
]);

class Clinica {
  #datos;

  constructor(datos) {
    this.#datos = { ...datos };
  }

  /**
   * @param {object} dto
   * @param {Date} [ahora] momento de la aceptación de los términos
   * @throws {ValidationError} faltan datos o no aceptó los términos
   * @throws {ConflictError} aceptó una versión de los términos que ya no es la vigente
   */
  static crear(dto, ahora = new Date()) {
    if (dto.acepta_terminos !== true) {
      throw new ValidationError('Para registrar la clínica hay que aceptar los Términos y condiciones y el Aviso de privacidad');
    }
    if (dto.version_terminos && dto.version_terminos !== VERSION_TERMINOS) {
      throw new ConflictError('Los Términos y condiciones se actualizaron. Recarga la página para leer la versión vigente.');
    }
    const clinica = new Clinica({
      nombre: typeof dto.nombre === 'string' ? dto.nombre.trim() : dto.nombre,
      email: typeof dto.email === 'string' ? dto.email.trim().toLowerCase() : dto.email,
      telefono: dto.telefono ?? null,
      direccion: dto.direccion ?? null,
      terminos_version: VERSION_TERMINOS,
      terminos_aceptados_en: ahora,
    });
    clinica.#validarInvariantes();
    return clinica;
  }

  #validarInvariantes() {
    if (!this.#datos.nombre || !this.#datos.email) {
      throw new ValidationError('Campos requeridos: nombre, email, password');
    }
  }

  get nombre() { return this.#datos.nombre; }
  get email() { return this.#datos.email; }

  /** Datos persistibles (el password_hash lo agrega el servicio). */
  aDatosPersistencia() {
    return { ...this.#datos };
  }
}

Clinica.ROLES_DEFAULT = ROLES_DEFAULT;
Clinica.VERSION_TERMINOS = VERSION_TERMINOS;

module.exports = Clinica;
