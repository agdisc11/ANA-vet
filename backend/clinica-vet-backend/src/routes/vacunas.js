const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { crearVacunaSchema } = require('../validators/clinicoSchema');

/**
 * Router de vacunas.
 * Recepción consulta el carnet para atender al tutor; aplicar una vacuna
 * es acto clínico (Veterinario o Auxiliar).
 */
function crearRouterVacunas({ vacunasController }) {
  const router = express.Router();
  router.use(authMiddleware);
  // '/all' debe declararse antes de '/:paciente_id'
  router.get('/all', requierePermiso('vacunas.ver'), vacunasController.getAll);
  router.get('/:paciente_id', requierePermiso('vacunas.ver'), vacunasController.getByPaciente);
  router.post('/', requierePermiso('vacunas.editar'), validate(crearVacunaSchema), vacunasController.create);
  return router;
}

const { vacunasController } = require('../container');
const router = crearRouterVacunas({ vacunasController });
router.crearRouterVacunas = crearRouterVacunas;

module.exports = router;
