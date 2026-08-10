const jwt = require('jsonwebtoken');
const { contextoPeticion } = require('../auth/contextoPeticion');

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
 * Middleware de autenticación JWT.
 * Verifica el token en el header Authorization: Bearer <token>
 * Inyecta req.user con { id, tipo, clinica_id }
 *   - tipo: 'clinica' | 'empleado'
 */
function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token no proporcionado' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, tipo, clinica_id, nombre }

    // Abre el contexto de la petición aquí, que es donde se establece la
    // identidad. Todo lo que corra después —controladores, servicios,
    // repositorios, triggers— puede saber quién opera sin que haya que
    // pasarlo de firma en firma. Ver src/auth/contextoPeticion.js.
    return contextoPeticion(req, res, next);
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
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
  authMiddleware, soloClinica, soloEmpleado,
  requierePermiso, PERMISOS,
  JWT_SECRET, SALT_ROUNDS,
};
