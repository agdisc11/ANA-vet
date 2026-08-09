// ─────────────────────────────────────────────────────────────
// Constantes del módulo Internamiento (espejo del dominio del backend:
// src/domain/EpisodioClinico.js). Si cambias la máquina de estados allá,
// actualiza TRANSICIONES aquí.
//
// Hospitalización y cirugía comparten este vocabulario: para la clínica
// son el mismo episodio del animal, y lo que importa es en qué punto va.
// ─────────────────────────────────────────────────────────────

export const ESTADOS = {
  PROGRAMADO: 'programado',
  EN_PROCESO: 'en_proceso',
  RECUPERACION: 'recuperacion',
  ALTA: 'alta',
  CANCELADO: 'cancelado',
};

export const TRANSICIONES = {
  programado: ['en_proceso', 'cancelado'],
  en_proceso: ['recuperacion', 'alta', 'cancelado'],
  // Una recaída regresa el animal a proceso: recuperación no es terminal
  recuperacion: ['alta', 'en_proceso', 'cancelado'],
  alta: [],
  cancelado: ['programado'],
};

/** Estados en los que el animal sigue bajo cuidado de la clínica. */
export const ESTADOS_ACTIVOS = ['programado', 'en_proceso', 'recuperacion'];

// Estilo por estado: chip de filtro, badge de tabla y botón de acción
export const ESTADO_CONFIG = {
  programado: {
    label: 'Programado',
    descripcion: 'Tiene algo agendado, aún no ingresa',
    chip: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
    boton: 'bg-violet-600 hover:bg-violet-700 text-white',
    punto: 'bg-violet-500',
    icono: '📅',
  },
  en_proceso: {
    label: 'En proceso',
    descripcion: 'Internado o en quirófano ahora',
    chip: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    boton: 'bg-amber-500 hover:bg-amber-600 text-white',
    punto: 'bg-amber-500',
    icono: '🏥',
  },
  recuperacion: {
    label: 'Recuperación',
    descripcion: 'Posoperatorio o convalecencia',
    chip: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
    boton: 'bg-sky-600 hover:bg-sky-700 text-white',
    punto: 'bg-sky-500',
    icono: '💤',
  },
  alta: {
    label: 'Alta',
    descripcion: 'Episodio cerrado',
    chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    boton: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    punto: 'bg-emerald-500',
    icono: '✅',
  },
  cancelado: {
    label: 'Cancelado',
    descripcion: 'No se realizó',
    chip: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
    boton: 'bg-slate-500 hover:bg-slate-600 text-white',
    punto: 'bg-slate-400',
    icono: '✕',
  },
};

/** Etiqueta de la ACCIÓN que lleva a cada estado (botones del detalle). */
export const ACCION_LABEL = {
  programado: '↺ Reactivar',
  en_proceso: '▶ Iniciar',
  recuperacion: '💤 Pasar a recuperación',
  alta: '✅ Dar de alta',
  cancelado: '✕ Cancelar',
};

/** Presentación por tipo de episodio (la fila del tablero no distingue tabla). */
export const TIPO_CONFIG = {
  hospitalizacion: {
    label: 'Hospitalización',
    corto: 'Hosp.',
    icono: '🏥',
    badge: 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300',
  },
  cirugia: {
    label: 'Cirugía',
    corto: 'Cx',
    icono: '🔪',
    badge: 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300',
  },
};

/** Opciones para los <select> de estado en los formularios. */
export const OPCIONES_ESTADO = Object.entries(ESTADO_CONFIG).map(([valor, cfg]) => ({
  valor,
  label: cfg.label,
}));

export const EMOJI_ESPECIE = {
  Perro: '🐕', Gato: '🐈', Conejo: '🐇', Ave: '🦜', Reptil: '🦎', Caballo: '🐴',
};

export const fmtFecha = (d) => (d ? new Date(d).toLocaleDateString('es-MX') : '—');
