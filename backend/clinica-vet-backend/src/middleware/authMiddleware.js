const jwt = require('jsonwebtoken');

if (!process.env.JWT_SECRET) {
  throw new Error(
    'FATAL: La variable de entorno JWT_SECRET no está definida. ' +
    'La aplicación no puede iniciarse sin ella. ' +
    'Defínela en tu archivo .env antes de arrancar el servidor.'
  );
}
const JWT_SECRET = process.env.JWT_SECRET;
const SALT_ROUNDS = 10;

/**
 * Verificador del estado real de la sesión (src/auth/sesiones.js). Lo
 * registra el container al arrancar; en tests de rutas no se registra y
 * solo se valida la firma del token.
 */
let verificarSesion = null;
function registrarVerificadorSesion(fn) {
  verificarSesion = fn;
}

/**
 * Middleware de autenticación JWT.
 * Verifica el token en el header Authorization: Bearer <token>
 * Inyecta req.user con { id, tipo, clinica_id }
 *   - tipo: 'clinica' | 'empleado'
 * Además rechaza sesiones revocadas: cuenta desactivada o borrada, o
 * token emitido antes de un cambio de contraseña / rol.
 */
async function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token no proporcionado' });
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try {
    // Algoritmo fijo: no se acepta un token que diga venir firmado de otra forma
    decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
  if (verificarSesion && !(await verificarSesion(decoded))) {
    return res.status(401).json({ error: 'Tu sesión ya no es válida. Inicia sesión de nuevo.' });
  }
  req.user = decoded; // { id, tipo, clinica_id, nombre, iat }
  next();
}

/**
 * Middleware que exige que el usuario autenticado sea de tipo 'clinica'
 * (es decir, el administrador/dueño de la clínica).
 */
function soloClinica(req, res, next) {
  if (!req.user || req.user.tipo !== 'clinica') {
    return res.status(403).json({ error: 'Acceso restringido a administradores de clínica' });
  }
  next();
}

/**
 * Middleware que exige que el usuario autenticado sea de tipo 'empleado'.
 */
function soloEmpleado(req, res, next) {
  if (!req.user || req.user.tipo !== 'empleado') {
    return res.status(403).json({ error: 'Acceso restringido a empleados' });
  }
  next();
}

/**
 * La autorización por capacidad vive en src/auth/permisos.js (RBAC por
 * nombre de rol). Las rutas usan `requierePermiso('...')` directamente;
 * se reexporta aquí para que cada router tenga un solo import de auth.
 */
const { requierePermiso, PERMISOS } = require('../auth/permisos');

module.exports = {
  authMiddleware, soloClinica, soloEmpleado, registrarVerificadorSesion,
  requierePermiso, PERMISOS,
  JWT_SECRET, SALT_ROUNDS,
};
