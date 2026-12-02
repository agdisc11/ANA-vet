const express = require('express');
const request = require('supertest');
const { loginCuentaLimiter, recuperacionCuentaLimiter } = require('../../src/middleware/rateLimiters');

// Cada test monta su propia app: los limitadores guardan contadores en memoria
function app(limiter, ruta, status = 401) {
  const a = express();
  a.use(express.json());
  a.use(ruta, limiter);
  a.post(`${ruta}${ruta.endsWith('recuperacion') ? '/solicitar' : ''}`, (req, res) => res.status(status).json({ error: 'x' }));
  a.post(`${ruta}/verificar`, (req, res) => res.json({ valido: false }));
  return a;
}

test('login: al 6º intento fallido con el MISMO correo responde 429, aunque cambie la IP', async () => {
  const a = app(loginCuentaLimiter, '/api/pruebalogin');
  for (let i = 0; i < 5; i++) {
    await request(a).post('/api/pruebalogin').set('X-Forwarded-For', `10.0.0.${i}`).send({ email: 'Dueno@X.mx' }).expect(401);
  }
  const res = await request(a).post('/api/pruebalogin').send({ email: 'dueno@x.mx ' });
  expect(res.status).toBe(429);
  expect(res.body.error).toMatch(/este correo/);
  // Otro correo no se ve afectado
  await request(a).post('/api/pruebalogin').send({ email: 'otra@x.mx' }).expect(401);
});

test('recuperación: 3 enlaces por correo por hora; verificar no cuenta', async () => {
  const a = app(recuperacionCuentaLimiter, '/api/recuperacion', 200);
  for (let i = 0; i < 3; i++) await request(a).post('/api/recuperacion/solicitar').send({ email: 'a@b.mx' }).expect(200);
  await request(a).post('/api/recuperacion/solicitar').send({ email: 'a@b.mx' }).expect(429);
  for (let i = 0; i < 5; i++) await request(a).post('/api/recuperacion/verificar').send({ token: 't' }).expect(200);
});
