const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate, validateQuery } = require('../middleware/validate');
const {
  crearCitaSchema,
  actualizarCitaSchema,
  cambiarEstadoSchema,
  listarCitasQuerySchema,
} = require('../validators/citaSchema');

/**
 * Router de la Agenda de citas.
 * Declarativo: autenticación → permiso → validación (Zod) → controlador.
 * Mover la agenda es trabajo de mostrador: recepción tiene agenda.editar.
 */
function crearRouterCitas({ citasController }) {
  const router = express.Router();

  router.use(authMiddleware);

  router.get('/', requierePermiso('agenda.ver'), validateQuery(listarCitasQuerySchema), citasController.getAll);
  // Debe declararse antes de '/:id' para que 'veterinarios' no se interprete como id
  router.get('/veterinarios', requierePermiso('agenda.ver'), citasController.getVeterinarios);
  router.get('/:id', requierePermiso('agenda.ver'), citasController.getById);
  router.post('/', requierePermiso('agenda.editar'), validate(crearCitaSchema), citasController.create);
  router.put('/:id/estado', requierePermiso('agenda.editar'), validate(cambiarEstadoSchema), citasController.cambiarEstado);
  router.put('/:id', requierePermiso('agenda.editar'), validate(actualizarCitaSchema), citasController.update);
  router.delete('/:id', requierePermiso('agenda.editar'), citasController.remove);

  return router;
}

const { citasController } = require('../container');
const router = crearRouterCitas({ citasController });
router.crearRouterCitas = crearRouterCitas;

module.exports = router;
