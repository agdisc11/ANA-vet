const express = require('express');
const request = require('supertest');

const errorHandler = require('../../src/middleware/errorHandler');
const { crearRecuperacionController, MENSAJE } = require('../../src/controllers/recuperacionController');
const { crearRouterRecuperacion } = require('../../src/routes/recuperacion');
const { ValidationError } = require('../../src/errors/ApiError');

function app(recuperacionService) {
  const a = express();
  a.use(express.json());
  a.use('/api/recuperacion', crearRouterRecuperacion({
    recuperacionController: crearRecuperacionController({ recuperacionService }),
  }));
  a.use(errorHandler);
  return a;
}

const servicio = () => ({
  solicitar: jest.fn(async () => undefined),
  verificar: jest.fn(async () => ({ valido: true })),
  restablecer: jest.fn(async () => ({ tipo: 'clinica' })),
});

test('solicitar responde lo mismo exista o no el correo, con el origen como base del enlace', async () => {
  const s = servicio();
  const res = await request(app(s)).post('/api/recuperacion/solicitar')
    .set('Origin', 'https://vaivet.onrender.com').send({ email: 'x@y.mx' });
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ mensaje: MENSAJE });
  expect(s.solicitar).toHaveBeenCalledWith('x@y.mx', { urlApp: 'https://vaivet.onrender.com' });
});

test('solicitar sin email: 400', async () => {
  await request(app(servicio())).post('/api/recuperacion/solicitar').send({}).expect(400);
});

test('restablecer: errores del servicio llegan como { error }', async () => {
  const s = servicio();
  s.restablecer.mockRejectedValue(new ValidationError('El enlace ya no es válido'));
  const res = await request(app(s)).post('/api/recuperacion/restablecer')
    .send({ token: 'abc', password_nueva: 'nueva-segura' });
  expect(res.status).toBe(400);
  expect(res.body.error).toMatch(/ya no es válido/);
});

test('verificar devuelve si el enlace sirve', async () => {
  const res = await request(app(servicio())).post('/api/recuperacion/verificar').send({ token: 'abc' });
  expect(res.body).toEqual({ valido: true });
});
