const asyncHandler = require('../middleware/asyncHandler');

/**
 * Controlador de internamientos — la vista unificada de hospitalización
 * y cirugía (capa HTTP, factory con DI).
 */
function crearInternamientosController({ internamientoService }) {
  return {
    // GET /api/internamientos?estado=
    getAll: asyncHandler(async (req, res) => {
      const { estado } = req.queryValidada;
      const [episodios, conteos] = await Promise.all([
        internamientoService.listar(req.user.clinica_id, { estado }),
        internamientoService.contarPorEstado(req.user.clinica_id),
      ]);
      res.json({ episodios, conteos });
    }),

    // PUT /api/internamientos/:tipo/:id/estado
    cambiarEstado: asyncHandler(async (req, res) => {
      const resultado = await internamientoService.cambiarEstado(
        req.params.tipo,
        req.params.id,
        req.user.clinica_id,
        req.body.estado
      );
      res.json({ mensaje: 'Estado actualizado', ...resultado });
    }),
  };
}

module.exports = { crearInternamientosController };
