const express = require('express');
const { validate } = require('../middleware/validate');
const { solicitarSchema, verificarSchema, restablecerSchema } = require('../validators/recuperacionSchema');

/**
 * Router de recuperación de contraseña. Público (sin sesión); el límite
 * de peticiones por IP se monta en index.js.
 */
function crearRouterRecuperacion({ recuperacionController }) {
  const router = express.Router();
  router.post('/solicitar', validate(solicitarSchema), recuperacionController.solicitar);
  router.post('/verificar', validate(verificarSchema), recuperacionController.verificar);
  router.post('/restablecer', validate(restablecerSchema), recuperacionController.restablecer);
  return router;
}

const { recuperacionController } = require('../container');
const router = crearRouterRecuperacion({ recuperacionController });
router.crearRouterRecuperacion = crearRouterRecuperacion;

module.exports = router;
