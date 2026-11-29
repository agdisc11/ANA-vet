const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');

const errorHandler = require('../../src/middleware/errorHandler');
const { crearSuscripcionController } = require('../../src/controllers/suscripcionController');
const { crearRouterSuscripcion, crearRouterWebhook } = require('../../src/routes/suscripcion');

function crearApp(suscripcionService) {
  const suscripcionController = crearSuscripcionController({ suscripcionService });
  const app = express();
  // Mismo orden que index.js: el webhook antes de express.json()
  app.use('/api/suscripcion/webhook', crearRouterWebhook({ suscripcionController }));
  app.use(express.json());
  app.use('/api/suscripcion', crearRouterSuscripcion({ suscripcionController }));
  app.use(errorHandler);
  return app;
}

const service = () => ({
  estado: jest.fn(async () => ({ plan: 'basico' })),
  contratar: jest.fn(async () => ({ url: 'https://checkout.stripe.com/x' })),
  portal: jest.fn(async () => ({ url: 'https://billing.stripe.com/x' })),
  procesarWebhook: jest.fn(async () => ({ procesado: true })),
});

const tokenAdmin = jwt.sign({ id: 4, tipo: 'clinica', clinica_id: 4 }, process.env.JWT_SECRET);
const tokenVet = jwt.sign({ id: 10, tipo: 'empleado', clinica_id: 4, rol_nombre: 'Veterinario' }, process.env.JWT_SECRET);

test('solo la cuenta de la clínica ve y paga el plan', async () => {
  const s = service();
  const app = crearApp(s);
  await request(app).get('/api/suscripcion').set('Authorization', `Bearer ${tokenVet}`).expect(403);
  await request(app).get('/api/suscripcion').set('Authorization', `Bearer ${tokenAdmin}`).expect(200, { plan: 'basico' });
  await request(app).post('/api/suscripcion/contratar').set('Authorization', `Bearer ${tokenVet}`).send({ plan: 'clinica' }).expect(403);
});

test('contratar valida el plan y usa el origen del navegador como regreso', async () => {
  const s = service();
  const app = crearApp(s);
  await request(app).post('/api/suscripcion/contratar').set('Authorization', `Bearer ${tokenAdmin}`).send({ plan: 'basico' }).expect(400);
  await request(app).post('/api/suscripcion/contratar')
    .set('Authorization', `Bearer ${tokenAdmin}`).set('Origin', 'https://demo.vaivet.mx')
    .send({ plan: 'hospital' }).expect(200);
  expect(s.contratar).toHaveBeenCalledWith(4, 'hospital', { urlApp: 'https://demo.vaivet.mx' });
});

test('el webhook recibe el cuerpo CRUDO (Buffer) y la firma', async () => {
  const s = service();
  const app = crearApp(s);
  const cuerpo = '{"type":"invoice.paid"}';
  await request(app).post('/api/suscripcion/webhook')
    .set('Content-Type', 'application/json').set('Stripe-Signature', 't=1,v1=abc')
    .send(cuerpo).expect(200);
  const [recibido, firma] = s.procesarWebhook.mock.calls[0];
  expect(Buffer.isBuffer(recibido)).toBe(true);
  expect(recibido.toString()).toBe(cuerpo);
  expect(firma).toBe('t=1,v1=abc');
});
