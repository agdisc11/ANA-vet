const express = require('express');
const { authMiddleware, soloClinica } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { contratarSchema } = require('../validators/suscripcionSchema');

/**
 * Router de "Plan y pagos". Solo la cuenta de la clínica (el dueño)
 * ve el plan y paga. El webhook de Stripe NO va aquí: necesita el
 * cuerpo crudo para verificar la firma y se monta en index.js antes de
 * express.json() (ver `crearRouterWebhook`).
 */
function crearRouterSuscripcion({ suscripcionController }) {
  const router = express.Router();
  router.get('/', authMiddleware, soloClinica, suscripcionController.estado);
  router.post('/contratar', authMiddleware, soloClinica, validate(contratarSchema), suscripcionController.contratar);
  router.post('/portal', authMiddleware, soloClinica, suscripcionController.portal);
  return router;
}

/** Webhook de Stripe: público (lo autentica la firma), cuerpo crudo. */
function crearRouterWebhook({ suscripcionController }) {
  const router = express.Router();
  router.post('/', express.raw({ type: 'application/json', limit: '1mb' }), suscripcionController.webhook);
  return router;
}

const { suscripcionController } = require('../container');
const router = crearRouterSuscripcion({ suscripcionController });
router.webhook = crearRouterWebhook({ suscripcionController });
router.crearRouterSuscripcion = crearRouterSuscripcion;
router.crearRouterWebhook = crearRouterWebhook;

module.exports = router;
