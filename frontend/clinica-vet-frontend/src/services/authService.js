import API from '../api';

/**
 * Servicio de autenticación: las llamadas HTTP de login/registro.
 * La gestión del token de axios y de localStorage vive en AuthContext
 * (es infraestructura de sesión, no acceso a datos).
 */
export const authService = {
  loginClinica: (email, password) => API.post('/clinicas/login', { email, password }).then((r) => r.data),
  loginEmpleado: (email, password) => API.post('/empleados/login', { email, password }).then((r) => r.data),
  registrarClinica: (payload) => API.post('/clinicas/registro', payload).then((r) => r.data),
  // Olvidé mi contraseña
  solicitarRecuperacion: (email) => API.post('/recuperacion/solicitar', { email }).then((r) => r.data),
  verificarEnlace: (token) => API.post('/recuperacion/verificar', { token }).then((r) => r.data),
  restablecerPassword: (token, password_nueva) =>
    API.post('/recuperacion/restablecer', { token, password_nueva }).then((r) => r.data),
};
