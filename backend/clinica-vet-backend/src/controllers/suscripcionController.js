const asyncHandler = require('../middleware/asyncHandler');

/**
 * Controlador de "Plan y pagos" (capa HTTP, factory con DI).
 *
 * `urlApp` es a dónde regresa Stripe al terminar: APP_URL si está
 * configurada (producción), si no el origen del navegador que pidió el
 * pago (desarrollo, túneles).
 */
function crearSuscripcionController({ suscripcionService, appUrl = null }) {
  const urlApp = (req) => (appUrl || req.get('origin') || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

  return {
    // GET /api/suscripcion
    estado: asyncHandler(async (req, res) => {
      res.json(await suscripcionService.estado(req.user.clinica_id));
    }),

    // POST /api/suscripcion/contratar  { plan }
    contratar: asyncHandler(async (req, res) => {
      res.json(await suscripcionService.contratar(req.user.clinica_id, req.body.plan, { urlApp: urlApp(req) }));
    }),

    // POST /api/suscripcion/portal
    portal: asyncHandler(async (req, res) => {
      res.json(await suscripcionService.portal(req.user.clinica_id, { urlApp: urlApp(req) }));
    }),

    // POST /api/suscripcion/webhook  (cuerpo crudo, lo llama Stripe)
    webhook: asyncHandler(async (req, res) => {
      const r = await suscripcionService.procesarWebhook(req.body, req.get('stripe-signature'));
      res.json({ recibido: true, ...r });
    }),
  };
}

module.exports = { crearSuscripcionController };
