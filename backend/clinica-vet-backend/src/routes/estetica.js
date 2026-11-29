const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate, validateQuery } = require('../middleware/validate');
const {
  crearEsteticaSchema,
  actualizarEsteticaSchema,
  cambiarEstadoEsteticaSchema,
  listarEsteticaQuerySchema,
} = require('../validators/esteticaSchema');

/**
 * Router del módulo Estética (grooming).
 * Ver: estilista, recepción, auxiliar y veterinario (este último para
 * revisar hallazgos). Registrar y mover visitas: estilista, recepción y
 * auxiliar. El veterinario no edita: los hallazgos los anota quien bañó.
 */
function crearRouterEstetica({ esteticaController }) {
  const router = express.Router();

  router.use(authMiddleware);

  router.get('/', requierePermiso('estetica.ver'), validateQuery(listarEsteticaQuerySchema), esteticaController.getAll);
  // Antes de '/:id' para que 'servicios' no se lea como id
  router.get('/servicios', requierePermiso('estetica.ver'), esteticaController.getServicios);
  router.get('/:id', requierePermiso('estetica.ver'), esteticaController.getById);
  router.post('/', requierePermiso('estetica.editar'), validate(crearEsteticaSchema), esteticaController.create);
  router.put('/:id/estado', requierePermiso('estetica.editar'), validate(cambiarEstadoEsteticaSchema), esteticaController.cambiarEstado);
  router.put('/:id', requierePermiso('estetica.editar'), validate(actualizarEsteticaSchema), esteticaController.update);

  return router;
}

const { esteticaController } = require('../container');
const router = crearRouterEstetica({ esteticaController });
router.crearRouterEstetica = crearRouterEstetica;

module.exports = router;
