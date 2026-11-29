const { query } = require('../db/connection');
const { ForbiddenError } = require('../errors/ApiError');

/**
 * RBAC por NOMBRE de rol.
 *
 * Los IDs de la tabla `roles` son AUTO_INCREMENT globales y los roles se
 * siembran por clínica: el id 2 solo es "Veterinario" en la PRIMERA
 * clínica registrada. El nombre del rol sí es estable (se siembra igual
 * en cada clínica, ver domain/Clinica.js).
 *
 * OCP: para dar o quitar capacidades solo se edita este mapa; ningún
 * middleware ni ruta cambia. '*' concede todos los permisos.
 *
 * El criterio es CLÍNICO vs. MOSTRADOR:
 *   - Veterinario  → escribe el expediente; no administra el negocio.
 *   - Recepcionista→ mueve la agenda, los tutores y el cobro; consulta el
 *                    estado del internamiento pero no edita historia clínica.
 *   - Auxiliar     → apoya en piso (hoja de tratamiento, vacunas, estado
 *                    del internamiento); sin reportes ni cobro.
 *   - Estilista    → estética/grooming: registra, trabaja y entrega a los
 *                    animales; ve la agenda y contacta al tutor. Sin
 *                    expediente clínico, cobro ni reportes.
 *
 * Estética: la mueven el estilista, recepción (recibe y entrega al animal)
 * y auxiliar (en muchas clínicas es quien baña). El veterinario la consulta
 * para revisar los hallazgos que anota el estilista, pero no la edita.
 *
 * Este mapa tiene un ESPEJO en el frontend
 * (frontend/clinica-vet-frontend/src/auth/permisos.js): si cambias uno,
 * cambia el otro. El backend es la fuente de verdad — ocultar un botón no
 * protege el endpoint.
 */

const PERMISOS = Object.freeze({
  AGENDA_VER: 'agenda.ver',
  AGENDA_EDITAR: 'agenda.editar',
  PACIENTES_VER: 'pacientes.ver',
  PACIENTES_EDITAR: 'pacientes.editar',
  TUTORES_VER: 'tutores.ver',
  TUTORES_EDITAR: 'tutores.editar',
  TUTORES_ELIMINAR: 'tutores.eliminar',
  CLINICO_VER: 'clinico.ver',
  CLINICO_EDITAR: 'clinico.editar',
  INTERNAMIENTO_ESTADO: 'internamiento.estado',
  VACUNAS_VER: 'vacunas.ver',
  VACUNAS_EDITAR: 'vacunas.editar',
  TRATAMIENTO_EDITAR: 'tratamiento.editar',
  FACTURACION: 'facturacion',
  INVENTARIO_VER: 'inventario.ver',
  INVENTARIO_EDITAR: 'inventario.editar',
  REPORTES_VER: 'reportes.ver',
  PERSONAL: 'personal',
  ESTETICA_VER: 'estetica.ver',
  ESTETICA_EDITAR: 'estetica.editar',
});

const PERMISOS_POR_ROL = {
  Administrador: ['*'],

  Veterinario: [
    PERMISOS.AGENDA_VER, PERMISOS.AGENDA_EDITAR,
    PERMISOS.PACIENTES_VER, PERMISOS.PACIENTES_EDITAR,
    PERMISOS.TUTORES_VER, PERMISOS.TUTORES_EDITAR, PERMISOS.TUTORES_ELIMINAR,
    PERMISOS.CLINICO_VER, PERMISOS.CLINICO_EDITAR,
    PERMISOS.INTERNAMIENTO_ESTADO,
    PERMISOS.VACUNAS_VER, PERMISOS.VACUNAS_EDITAR,
    PERMISOS.TRATAMIENTO_EDITAR,
    PERMISOS.FACTURACION,
    PERMISOS.INVENTARIO_VER,
    PERMISOS.REPORTES_VER,
    PERMISOS.ESTETICA_VER,
  ],

  Recepcionista: [
    PERMISOS.AGENDA_VER, PERMISOS.AGENDA_EDITAR,
    PERMISOS.PACIENTES_VER, PERMISOS.PACIENTES_EDITAR,
    PERMISOS.TUTORES_VER, PERMISOS.TUTORES_EDITAR,
    // Ve el expediente y el tablero de internamiento (necesita saber si
    // el animal está internado para atender al tutor), pero no escribe
    // en la historia clínica ni mueve el estado del episodio.
    PERMISOS.CLINICO_VER,
    PERMISOS.VACUNAS_VER,
    PERMISOS.FACTURACION,
    PERMISOS.INVENTARIO_VER,
    PERMISOS.ESTETICA_VER, PERMISOS.ESTETICA_EDITAR,
  ],

  Auxiliar: [
    PERMISOS.AGENDA_VER,
    PERMISOS.PACIENTES_VER,
    PERMISOS.TUTORES_VER,
    PERMISOS.CLINICO_VER,
    PERMISOS.INTERNAMIENTO_ESTADO,
    PERMISOS.VACUNAS_VER, PERMISOS.VACUNAS_EDITAR,
    PERMISOS.TRATAMIENTO_EDITAR,
    PERMISOS.INVENTARIO_VER,
    PERMISOS.ESTETICA_VER, PERMISOS.ESTETICA_EDITAR,
  ],

  Estilista: [
    PERMISOS.AGENDA_VER,
    PERMISOS.PACIENTES_VER,
    PERMISOS.TUTORES_VER,
    PERMISOS.ESTETICA_VER, PERMISOS.ESTETICA_EDITAR,
  ],
};

// Cache nombre de rol por (clinica, rol_id) — evita una query por petición.
const cacheRoles = new Map();
const TTL_CACHE_MS = 60_000;

async function resolverNombreRol(rolId, clinicaId) {
  if (!rolId) return null;
  const clave = `${clinicaId}:${rolId}`;
  const entrada = cacheRoles.get(clave);
  if (entrada && entrada.expira > Date.now()) return entrada.nombre;

  const rows = await query(
    'SELECT nombre FROM roles WHERE id = ? AND clinica_id = ?',
    [rolId, clinicaId]
  );
  const nombre = rows[0]?.nombre ?? null;
  cacheRoles.set(clave, { nombre, expira: Date.now() + TTL_CACHE_MS });
  return nombre;
}

/** Permisos efectivos de un rol (lista vacía si el rol no está en el mapa). */
function permisosDeRol(nombreRol) {
  return PERMISOS_POR_ROL[nombreRol] ?? [];
}

/** ¿El rol tiene el permiso? '*' concede todo. */
function rolPuede(nombreRol, permiso) {
  const permisos = permisosDeRol(nombreRol);
  return permisos.includes('*') || permisos.includes(permiso);
}

/**
 * Middleware: exige que el usuario autenticado tenga `permiso`.
 *   - tipo 'clinica' (dueño/admin) → siempre permitido.
 *   - tipo 'empleado' → se resuelve su rol (del JWT si trae rol_nombre,
 *     con fallback a BD para tokens emitidos antes de este cambio) y se
 *     consulta el mapa PERMISOS_POR_ROL.
 */
function requierePermiso(permiso) {
  return async (req, res, next) => {
    try {
      if (!req.user) throw new ForbiddenError('Acceso denegado');
      if (req.user.tipo === 'clinica') return next();

      const nombreRol =
        req.user.rol_nombre || (await resolverNombreRol(req.user.rol_id, req.user.clinica_id));

      if (rolPuede(nombreRol, permiso)) return next();
      throw new ForbiddenError('No tienes permiso para realizar esta acción');
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  requierePermiso,
  resolverNombreRol,
  permisosDeRol,
  rolPuede,
  PERMISOS,
  PERMISOS_POR_ROL,
};
