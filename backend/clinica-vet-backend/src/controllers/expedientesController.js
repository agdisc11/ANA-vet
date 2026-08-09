const asyncHandler = require('../middleware/asyncHandler');

/** Controlador de expedientes (capa HTTP, factory con DI). */
function crearExpedientesController({ expedienteService }) {
  return {
    // GET /api/expedientes/:paciente_id
    getByPaciente: asyncHandler(async (req, res) => {
      const expedientes = await expedienteService.listarPorPaciente(
        req.params.paciente_id,
        req.user.clinica_id
      );
      res.json(expedientes);
    }),

    // POST /api/expedientes
    create: asyncHandler(async (req, res) => {
      const id = await expedienteService.abrir(req.body.paciente_id, req.user.clinica_id);
      res.json({ id, mensaje: 'Expediente creado' });
    }),

    // POST /api/expedientes/activo — expediente sobre el que atender ahora
    // (reutiliza el más reciente; abre uno solo si el paciente no tiene)
    activo: asyncHandler(async (req, res) => {
      const { id, creado } = await expedienteService.abrirOReutilizar(
        req.body.paciente_id,
        req.user.clinica_id
      );
      res.json({
        id,
        creado,
        mensaje: creado ? 'Expediente creado' : 'Expediente existente',
      });
    }),
  };
}

module.exports = { crearExpedientesController };
