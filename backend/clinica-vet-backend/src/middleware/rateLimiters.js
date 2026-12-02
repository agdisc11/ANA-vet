const rateLimit = require('express-rate-limit');

/**
 * Limitadores de tasa para endpoints sensibles.
 *
 * loginLimiter: máx. 10 intentos FALLIDOS por IP cada 15 minutos
 * (skipSuccessfulRequests: los logins correctos no cuentan, así un
 * equipo compartiendo IP no se bloquea por uso normal).
 *
 * registroLimiter: máx. 5 registros de clínica por IP por hora
 * (previene creación masiva de cuentas).
 *
 * busquedaLimiter: la búsqueda global se dispara al teclear, así que el
 * tope es alto (holgado para varias recepcionistas tras la misma IP
 * pública) pero acota el coste de un script que la martillee: cada
 * petición son dos consultas con LIKE '%…%' contra la BD.
 */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos fallidos de inicio de sesión. Intenta de nuevo en 15 minutos.' },
});

const registroLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados registros desde esta dirección. Intenta de nuevo más tarde.' },
});

const busquedaLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas búsquedas seguidas. Espera unos segundos.' },
});

/**
 * recuperacionLimiter: "olvidé mi contraseña" manda correos; 10 por IP
 * cada hora frena que alguien use el formulario para llenar buzones
 * ajenos o agotar la cuota de Brevo.
 */
const recuperacionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas solicitudes de recuperación. Intenta de nuevo en una hora.' },
});

/**
 * Límites por CUENTA (correo), además de los de por IP: frenan a quien
 * prueba contraseñas contra un mismo correo desde muchas IPs.
 *  - login: 5 intentos fallidos por correo cada 15 min (los correctos no
 *    cuentan). Se separa por ruta: clínica y personal llevan su cuenta.
 *  - recuperación: 3 correos por hora al mismo buzón.
 * La respuesta es la misma exista o no la cuenta.
 */
const claveCorreo = (req) => `${req.baseUrl}|${String(req.body?.email ?? '').trim().toLowerCase()}`;

const loginCuentaLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  keyGenerator: claveCorreo,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos fallidos con este correo. Espera 15 minutos o recupera tu contraseña.' },
});

const recuperacionCuentaLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  keyGenerator: claveCorreo,
  // Solo cuenta el envío del enlace, no verificar/restablecer
  skip: (req) => !req.path.startsWith('/solicitar'),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Ya enviamos varios enlaces a ese correo. Revisa tu bandeja (y spam) o intenta en una hora.' },
});

module.exports = {
  loginLimiter, registroLimiter, busquedaLimiter, recuperacionLimiter,
  loginCuentaLimiter, recuperacionCuentaLimiter,
};
