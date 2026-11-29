const asyncHandler = require('../middleware/asyncHandler');

/**
 * Controlador del módulo Estética (capa HTTP, factory con DI).
 */
function crearEsteticaController({ esteticaService }) {
  return {
    // GET /api/estetica?desde=&hasta=&paciente_id=&estado=
    getAll: asyncHandler(async (req, res) => {
      const { desde, hasta, paciente_id, estado } = req.queryValidada;
      const visitas = await esteticaService.listar(req.user.clinica_id, {
        desde, hasta, pacienteId: paciente_id, estado,
      });
      res.json(visitas);
    }),

    // GET /api/estetica/servicios — catálogo para el formulario
    getServicios: asyncHandler(async (req, res) => {
      res.json(esteticaService.catalogo());
    }),

    // GET /api/estetica/:id
    getById: asyncHandler(async (req, res) => {
      res.json(await esteticaService.obtener(req.params.id, req.user.clinica_id));
    }),

    // POST /api/estetica — registra el ingreso del animal
    create: asyncHandler(async (req, res) => {
      const id = await esteticaService.registrar(req.body, req.user.clinica_id);
      res.status(201).json({ id, mensaje: 'Ingreso registrado' });
    }),

    // PUT /api/estetica/:id
    update: asyncHandler(async (req, res) => {
      await esteticaService.actualizar(req.params.id, req.body, req.user.clinica_id);
      res.json({ mensaje: 'Visita actualizada' });
    }),

    // PUT /api/estetica/:id/estado
    cambiarEstado: asyncHandler(async (req, res) => {
      const estado = await esteticaService.cambiarEstado(req.params.id, req.body.estado, req.user.clinica_id);
      res.json({ mensaje: 'Estado actualizado', estado });
    }),
  };
}

module.exports = { crearEsteticaController };
