/**
 * Errores tipados de la aplicación.
 *
 * Los servicios y entidades de dominio lanzan estos errores; el middleware
 * global `errorHandler` lee `err.status` y responde `{ error: message }`.
 * Así los controladores no necesitan try/catch ni conocer códigos HTTP
 * de cada caso de negocio.
 */
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
  }
}

class ValidationError extends ApiError {
  constructor(message = 'Datos inválidos') {
    super(400, message);
  }
}

class NotFoundError extends ApiError {
  constructor(message = 'Recurso no encontrado') {
    super(404, message);
  }
}

class UnauthorizedError extends ApiError {
  constructor(message = 'Credenciales incorrectas') {
    super(401, message);
  }
}

class ForbiddenError extends ApiError {
  constructor(message = 'Acceso denegado') {
    super(403, message);
  }
}

class ConflictError extends ApiError {
  constructor(message = 'Conflicto con el estado actual del recurso') {
    super(409, message);
  }
}

/** 402: la acción la permite un plan superior (p. ej. más usuarios). */
class PagoRequeridoError extends ApiError {
  constructor(message = 'Esta acción requiere un plan de pago') {
    super(402, message);
  }
}

/** 503: un servicio externo (p. ej. pagos) no está configurado. */
class ServicioNoDisponibleError extends ApiError {
  constructor(message = 'Servicio no disponible') {
    super(503, message);
  }
}

module.exports = {
  ApiError, ValidationError, NotFoundError, UnauthorizedError, ForbiddenError, ConflictError,
  PagoRequeridoError, ServicioNoDisponibleError,
};
