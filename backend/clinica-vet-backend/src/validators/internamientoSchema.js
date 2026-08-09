const { z } = require('zod');
const EpisodioClinico = require('../domain/EpisodioClinico');

/**
 * Esquemas DTO del módulo Internamiento.
 * La forma la valida Zod; la transición entre estados la valida la
 * entidad EpisodioClinico (mismo reparto que Cita / citaSchema).
 */

const cambiarEstadoInternamientoSchema = z.object({
  estado: z.enum(Object.values(EpisodioClinico.ESTADOS), {
    error: () => `estado debe ser uno de: ${Object.values(EpisodioClinico.ESTADOS).join(', ')}`,
  }),
});

/** Filtro del tablero: ausente o '' → sin filtro (todos los estados). */
const listarInternamientosQuerySchema = z.object({
  estado: z.preprocess(
    (v) => (v === undefined || v === null || v === '' ? null : v),
    z.enum(Object.values(EpisodioClinico.ESTADOS), {
      error: () => `estado debe ser uno de: ${Object.values(EpisodioClinico.ESTADOS).join(', ')}`,
    }).nullable()
  ).default(null),
});

module.exports = {
  cambiarEstadoInternamientoSchema,
  listarInternamientosQuerySchema,
};
