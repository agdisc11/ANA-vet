const { z } = require('zod');
const { textoRequerido } = require('./tipos');

const solicitarSchema = z.object({ email: textoRequerido('email', 150) });
const verificarSchema = z.object({ token: textoRequerido('token', 100) });
const restablecerSchema = z.object({
  token: textoRequerido('token', 100),
  password_nueva: textoRequerido('password_nueva', 100),
});

module.exports = { solicitarSchema, verificarSchema, restablecerSchema };
