// ─────────────────────────────────────────────────────────────
// Permisos por rol — ESPEJO de backend/src/auth/permisos.js.
// Si cambias uno, cambia el otro.
//
// Esto decide qué se PINTA (menú, botones, rutas). Quien decide qué se
// PUEDE es el backend: ocultar un botón no protege un endpoint, así que
// cada permiso de aquí tiene su `requierePermiso(...)` allá.
//
// Criterio: clínico vs. mostrador.
//   Veterinario   → escribe el expediente; no administra el negocio.
//   Recepcionista → agenda, tutores y cobro; ve el estado del
//                   internamiento pero no edita historia clínica.
//   Auxiliar      → apoyo en piso (hoja de tratamiento, vacunas); sin
//                   reportes ni cobro.
// ─────────────────────────────────────────────────────────────

export const PERMISOS = Object.freeze({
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

export const PERMISOS_POR_ROL = Object.freeze({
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

  // Estética/grooming: su trabajo vive en el tablero de Estética; ve la
  // agenda y los datos del tutor para avisar que el animal está listo.
  Estilista: [
    PERMISOS.AGENDA_VER,
    PERMISOS.PACIENTES_VER,
    PERMISOS.TUTORES_VER,
    PERMISOS.ESTETICA_VER, PERMISOS.ESTETICA_EDITAR,
  ],
});

/**
 * Pantalla de aterrizaje por rol. Recepción y auxiliares trabajan sobre
 * el tablero del día, no sobre la torre de control: mandarlos al
 * Dashboard es mandarlos a una pantalla que no pueden usar.
 */
export const INICIO_POR_ROL = Object.freeze({
  Administrador: '/',
  Veterinario: '/',
  Recepcionista: '/flujo',
  Auxiliar: '/flujo',
  Estilista: '/estetica',
});

export function permisosDeRol(rol) {
  return PERMISOS_POR_ROL[rol] ?? [];
}

/** ¿El rol tiene el permiso? '*' concede todo. Sin permiso pedido → sí. */
export function rolPuede(rol, permiso) {
  if (!permiso) return true;
  const permisos = permisosDeRol(rol);
  return permisos.includes('*') || permisos.includes(permiso);
}

export function inicioDeRol(rol) {
  return INICIO_POR_ROL[rol] ?? '/';
}
