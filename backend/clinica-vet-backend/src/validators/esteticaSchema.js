const { z } = require('zod');
const { textoOpcional, idRequerido, idOpcional, fechaRequerida } = require('./tipos');
const Estetica = require('../domain/Estetica');

/**
 * Esquemas DTO del módulo Estética.
 * Zod valida la forma; la entidad Estetica valida las reglas
 * (catálogo de servicios, transiciones de estado).
 */

const horaOpcional = z.preprocess(
  (v) => {
    if (v === undefined || v === null || v === '') return null;
    const m = String(v).trim().match(/^(\d{2}:\d{2})(:\d{2})?$/);
    return m ? m[1] : String(v).trim();
  },
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'hora_ingreso debe tener formato HH:MM').nullable()
);

const servicios = z.preprocess(
  (v) => (typeof v === 'string' ? v.split(',') : v),
  z.array(z.string().trim().min(1), { error: () => 'servicios debe ser una lista' })
    .min(1, 'Elige al menos un servicio de estética')
    .max(15, 'Demasiados servicios en una sola visita')
);

const comportamiento = z.preprocess(
  (v) => (v === undefined || v === null || v === '' ? null : String(v).trim()),
  z.enum(Estetica.COMPORTAMIENTOS, {
    error: () => `comportamiento debe ser uno de: ${Estetica.COMPORTAMIENTOS.join(', ')}`,
  }).nullable()
);

const precio = z.preprocess(
  (v) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(v);
    return Number.isNaN(n) ? v : n;
  },
  z.number('precio debe ser numérico').min(0, 'El precio no puede ser negativo').max(1_000_000).nullable()
);

const camposVisita = {
  paciente_id: idRequerido('paciente_id'),
  cita_id: idOpcional('cita_id'),
  empleado_id: idOpcional('empleado_id'),
  fecha: fechaRequerida('fecha'),
  hora_ingreso: horaOpcional,
  servicios,
  indicaciones: textoOpcional('indicaciones', 2000),
  comportamiento,
  hallazgos: textoOpcional('hallazgos', 2000),
  notas: textoOpcional('notas', 2000),
  precio,
};

const crearEsteticaSchema = z.object(camposVisita);
const actualizarEsteticaSchema = z.object(camposVisita);

const cambiarEstadoEsteticaSchema = z.object({
  estado: z.enum(Object.values(Estetica.ESTADOS), {
    error: () => `estado debe ser uno de: ${Object.values(Estetica.ESTADOS).join(', ')}`,
  }),
});

const listarEsteticaQuerySchema = z.object({
  desde: fechaRequerida('desde').optional().nullable().default(null),
  hasta: fechaRequerida('hasta').optional().nullable().default(null),
  paciente_id: idOpcional('paciente_id').optional().default(null),
  estado: z.enum(Object.values(Estetica.ESTADOS)).optional().nullable().default(null),
});

module.exports = {
  crearEsteticaSchema,
  actualizarEsteticaSchema,
  cambiarEstadoEsteticaSchema,
  listarEsteticaQuerySchema,
};
