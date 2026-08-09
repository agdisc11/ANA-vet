const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { crearTutorSchema, actualizarTutorSchema } = require('../validators/tutorSchema');

/**
 * Router de tutores.
 * Alta y edición las hace recepción; baja y veto son decisión clínica
 * (Administrador o Veterinario), igual que en la versión anterior.
 */
function crearRouterTutores({ tutoresController }) {
  const router = express.Router();

  router.use(authMiddleware);

  router.get('/', requierePermiso('tutores.ver'), tutoresController.getAll);
  router.post('/', requierePermiso('tutores.editar'), validate(crearTutorSchema), tutoresController.create);
  router.put('/:id/vetar', requierePermiso('tutores.eliminar'), tutoresController.vetar);
  router.put('/:id', requierePermiso('tutores.editar'), validate(actualizarTutorSchema), tutoresController.update);
  router.delete('/:id', requierePermiso('tutores.eliminar'), tutoresController.remove);

  return router;
}

const { tutoresController } = require('../container');
const router = crearRouterTutores({ tutoresController });
router.crearRouterTutores = crearRouterTutores;

module.exports = router;
