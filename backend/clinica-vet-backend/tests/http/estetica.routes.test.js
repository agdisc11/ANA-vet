const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');

const errorHandler = require('../../src/middleware/errorHandler');
const { JWT_SECRET } = require('../../src/middleware/authMiddleware');
const { crearEsteticaController } = require('../../src/controllers/esteticaController');
const { crearRouterEstetica } = require('../../src/routes/estetica');

/**
 * Estética a nivel HTTP: validación de entrada y RBAC por rol.
 * Estilista, recepción y auxiliar registran y mueven visitas;
 * el veterinario solo consulta (revisa hallazgos).
 */

const CLINICA = 42;
const tokenDe = (payload) => `Bearer ${jwt.sign(payload, JWT_SECRET)}`;
const comoRol = (rol) => ({ Authorization: tokenDe({ id: 7, tipo: 'empleado', clinica_id: CLINICA, rol_nombre: rol }) });
const comoClinica = { Authorization: tokenDe({ id: CLINICA, tipo: 'clinica', clinica_id: CLINICA }) };

function crearServicio() {
  return {
    listar: jest.fn(async () => []),
    catalogo: jest.fn(() => [{ clave: 'bano', nombre: 'Baño' }]),
    obtener: jest.fn(async () => ({ id: 1 })),
    registrar: jest.fn(async () => 5),
    actualizar: jest.fn(async () => undefined),
    cambiarEstado: jest.fn(async (id, estado) => estado),
  };
}

function crearApp(esteticaService) {
  const app = express();
  app.use(express.json());
  app.use('/api/estetica', crearRouterEstetica({ esteticaController: crearEsteticaController({ esteticaService }) }));
  app.use(errorHandler);
  return app;
}

const ingreso = { paciente_id: 3, fecha: '2026-11-29', hora_ingreso: '10:30', servicios: ['bano', 'unas'], precio: '350' };

beforeAll(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());

describe('GET /api/estetica', () => {
  test('401 sin token', async () => {
    expect((await request(crearApp(crearServicio())).get('/api/estetica')).status).toBe(401);
  });

  test('pasa los filtros validados al servicio', async () => {
    const servicio = crearServicio();
    const res = await request(crearApp(servicio)).get('/api/estetica?desde=2026-11-29&hasta=2026-11-29&paciente_id=3').set(comoClinica);
    expect(res.status).toBe(200);
    expect(servicio.listar).toHaveBeenCalledWith(CLINICA, { desde: '2026-11-29', hasta: '2026-11-29', pacienteId: 3, estado: null });
  });

  test('el catálogo no se confunde con un id', async () => {
    const res = await request(crearApp(crearServicio())).get('/api/estetica/servicios').set(comoRol('Estilista'));
    expect(res.status).toBe(200);
    expect(res.body[0].clave).toBe('bano');
  });
});

describe('POST /api/estetica', () => {
  test('normaliza la entrada (precio a número, hora HH:MM)', async () => {
    const servicio = crearServicio();
    const res = await request(crearApp(servicio)).post('/api/estetica').set(comoRol('Estilista')).send(ingreso);
    expect(res.status).toBe(201);
    const [dto, clinicaId] = servicio.registrar.mock.calls[0];
    expect(clinicaId).toBe(CLINICA);
    expect(dto.precio).toBe(350);
    expect(dto.empleado_id).toBeNull();
  });

  test('400 sin servicios', async () => {
    const res = await request(crearApp(crearServicio())).post('/api/estetica').set(comoClinica).send({ ...ingreso, servicios: [] });
    expect(res.status).toBe(400);
  });

  test('400 con estado inválido', async () => {
    const res = await request(crearApp(crearServicio())).put('/api/estetica/1/estado').set(comoClinica).send({ estado: 'volando' });
    expect(res.status).toBe(400);
  });
});

describe('RBAC de Estética', () => {
  test.each(['Estilista', 'Recepcionista', 'Auxiliar'])('%s registra y mueve visitas', async (rol) => {
    const app = crearApp(crearServicio());
    expect((await request(app).post('/api/estetica').set(comoRol(rol)).send(ingreso)).status).toBe(201);
    expect((await request(app).put('/api/estetica/1/estado').set(comoRol(rol)).send({ estado: 'en_proceso' })).status).toBe(200);
  });

  test('el veterinario consulta pero no edita', async () => {
    const app = crearApp(crearServicio());
    expect((await request(app).get('/api/estetica').set(comoRol('Veterinario'))).status).toBe(200);
    expect((await request(app).post('/api/estetica').set(comoRol('Veterinario')).send(ingreso)).status).toBe(403);
  });

  test('un rol desconocido no entra', async () => {
    expect((await request(crearApp(crearServicio())).get('/api/estetica').set(comoRol('Becario'))).status).toBe(403);
  });
});
