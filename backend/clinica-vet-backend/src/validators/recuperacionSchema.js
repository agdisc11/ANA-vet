const { z } = require('zod');
const { textoRequerido, passwordNueva } = require('./tipos');

const solicitarSchema = z.object({ email: textoRequerido('email', 150) });
const verificarSchema = z.object({ token: textoRequerido('token', 100) });
const restablecerSchema = z.object({
  token: textoRequerido('token', 100),
  password_nueva: passwordNueva('password_nueva'),
});

module.exports = { solicitarSchema, verificarSchema, restablecerSchema };
