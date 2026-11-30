const asyncHandler = require('../middleware/asyncHandler');

/**
 * "Olvidé mi contraseña" (capa HTTP). Rutas públicas.
 * El enlace del correo apunta a APP_URL (producción) o al origen del
 * navegador que lo pidió (desarrollo).
 */
const MENSAJE = 'Si ese correo tiene una cuenta en Vai-Vet, te enviamos un enlace para elegir una contraseña nueva. Revisa también la carpeta de spam.';

function crearRecuperacionController({ recuperacionService, appUrl = null }) {
  const urlApp = (req) => (appUrl || req.get('origin') || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

  return {
    // POST /api/recuperacion/solicitar  { email }
    solicitar: asyncHandler(async (req, res) => {
      await recuperacionService.solicitar(req.body.email, { urlApp: urlApp(req) });
      res.json({ mensaje: MENSAJE });
    }),

    // POST /api/recuperacion/verificar  { token }
    verificar: asyncHandler(async (req, res) => {
      res.json(await recuperacionService.verificar(req.body.token));
    }),

    // POST /api/recuperacion/restablecer  { token, password_nueva }
    restablecer: asyncHandler(async (req, res) => {
      await recuperacionService.restablecer(req.body.token, req.body.password_nueva);
      res.json({ mensaje: 'Listo: ya puedes iniciar sesión con tu contraseña nueva.' });
    }),
  };
}

module.exports = { crearRecuperacionController, MENSAJE };
