const express = require('express');
const { authMiddleware, requierePermiso } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { crearCirugiaSchema } = require('../validators/clinicoSchema');

/**
 * Router de cirugías. El tablero unificado con hospitalización vive en
 * /api/internamientos; esto sigue siendo el detalle por expediente.
 */
function crearRouterCirugias({ cirugiasController }) {
  const router = express.Router();
  router.use(authMiddleware);
  // '/all' debe declararse antes de '/:expediente_id'
  router.get('/all', requierePermiso('clinico.ver'), cirugiasController.getAll);
  router.get('/:expediente_id', requierePermiso('clinico.ver'), cirugiasController.getByExpediente);
  router.post('/', requierePermiso('clinico.editar'), validate(crearCirugiaSchema), cirugiasController.create);
  return router;
}

const { cirugiasController } = require('../container');
const router = crearRouterCirugias({ cirugiasController });
router.crearRouterCirugias = crearRouterCirugias;

module.exports = router;
