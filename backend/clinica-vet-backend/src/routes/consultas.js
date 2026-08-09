const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { crearConsultaSchema } = require('../validators/clinicoSchema');

/**
 * Router de consultas.
 * Leer el expediente lo puede todo el equipo; escribir en él es acto
 * clínico (Administrador o Veterinario).
 */
function crearRouterConsultas({ consultasController }) {
  const router = express.Router();
  router.use(authMiddleware);
  // '/all' debe declararse antes de '/:expediente_id'
  router.get('/all', requierePermiso('clinico.ver'), consultasController.getAll);
  router.get('/:expediente_id', requierePermiso('clinico.ver'), consultasController.getByExpediente);
  router.post('/', requierePermiso('clinico.editar'), validate(crearConsultaSchema), consultasController.create);
  return router;
}

const { consultasController } = require('../container');
const router = crearRouterConsultas({ consultasController });
router.crearRouterConsultas = crearRouterConsultas;

module.exports = router;
