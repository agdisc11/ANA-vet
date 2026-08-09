const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');

const errorHandler = require('../../src/middleware/errorHandler');
const { JWT_SECRET } = require('../../src/middleware/authMiddleware');
const { crearConsultasController } = require('../../src/controllers/consultasController');
const { crearInternamientosController } = require('../../src/controllers/internamientosController');
const { crearEmpleadosController } = require('../../src/controllers/empleadosController');
const { crearServiciosCatalogoController } = require('../../src/controllers/serviciosCatalogoController');
const { crearRouterConsultas } = require('../../src/routes/consultas');
const { crearRouterInternamientos } = require('../../src/routes/internamientos');
const { crearRouterEmpleados } = require('../../src/routes/empleados');
const { crearRouterServiciosCatalogo } = require('../../src/routes/servicios-catalogo');

/**
 * RBAC a nivel HTTP.
 *
 * Ocultar un link del menú no protege nada: estas pruebas van contra la
 * API con el token de cada rol y comprueban que el backend rechaza por
 * su cuenta. Los tokens llevan `rol_nombre`, así que permisos.js resuelve
 * el rol sin consultar la tabla `roles` (no hay MySQL en los tests).
 */

const CLINICA = 42;

const tokenDe = (payload) => `Bearer ${jwt.sign(payload, JWT_SECRET)}`;

const comoClinica = { Authorization: tokenDe({ id: CLINICA, tipo: 'clinica', clinica_id: CLINICA }) };
const comoRol = (rol) =>
  ({ Authorization: tokenDe({ id: 7, tipo: 'empleado', clinica_id: CLINICA, rol_nombre: rol }) });

function crearApp() {
  const app = express();
  app.use(express.json());

  app.use('/api/consultas', crearRouterConsultas({
    consultasController: crearConsultasController({
      consultaService: {
        listarTodas: jest.fn(async () => []),
        listarPorExpediente: jest.fn(async () => []),
        registrar: jest.fn(async () => 1),
      },
    }),
  }));

  app.use('/api/internamientos', crearRouterInternamientos({
    internamientosController: crearInternamientosController({
      internamientoService: {
        listar: jest.fn(async () => []),
        contarPorEstado: jest.fn(async () => ({})),
        cambiarEstado: jest.fn(async () => ({ id: 5, tipo: 'hospitalizacion', estado: 'alta' })),
      },
    }),
  }));

  app.use('/api/empleados', crearRouterEmpleados({
    empleadosController: crearEmpleadosController({
      empleadoService: {
        listar: jest.fn(async () => [{ id: 1, nombre: 'Ana', email: 'ana@clinica.mx', telefono: '5544101020' }]),
        login: jest.fn(),
      },
    }),
  }));

  app.use('/api/servicios-catalogo', crearRouterServiciosCatalogo({
    serviciosCatalogoController: crearServiciosCatalogoController({
      servicioCatalogoService: {
        listar: jest.fn(async () => []),
        crear: jest.fn(async () => 1),
        actualizar: jest.fn(async () => undefined),
      },
    }),
  }));

  app.use(errorHandler);
  return app;
}

describe('Sin sesión', () => {
  test('la API responde 401, no 200', async () => {
    const res = await request(crearApp()).get('/api/internamientos');
    expect(res.status).toBe(401);
  });
});

describe('Administrador (tipo clinica)', () => {
  test('pasa a todo sin consultar el mapa de roles', async () => {
    const app = crearApp();
    expect((await request(app).get('/api/internamientos').set(comoClinica)).status).toBe(200);
    expect((await request(app).post('/api/consultas').set(comoClinica).send({ expediente_id: 1 })).status).toBe(200);
  });
});

describe('Veterinario', () => {
  test('lee y escribe el expediente', async () => {
    const app = crearApp();
    expect((await request(app).get('/api/consultas/all').set(comoRol('Veterinario'))).status).toBe(200);
    expect(
      (await request(app).post('/api/consultas').set(comoRol('Veterinario')).send({ expediente_id: 1 })).status
    ).toBe(200);
  });

  test('mueve el estado de un internamiento', async () => {
    const res = await request(crearApp())
      .put('/api/internamientos/hospitalizacion/5/estado')
      .set(comoRol('Veterinario'))
      .send({ estado: 'alta' });
    expect(res.status).toBe(200);
  });
});

describe('Recepcionista', () => {
  test('CONSULTA el tablero de internamiento (necesita saber si el animal está internado)', async () => {
    const res = await request(crearApp()).get('/api/internamientos').set(comoRol('Recepcionista'));
    expect(res.status).toBe(200);
  });

  test('NO escribe en la historia clínica', async () => {
    const res = await request(crearApp())
      .post('/api/consultas')
      .set(comoRol('Recepcionista'))
      .send({ expediente_id: 1 });
    expect(res.status).toBe(403);
  });

  test('NO mueve el estado de un internamiento', async () => {
    const res = await request(crearApp())
      .put('/api/internamientos/hospitalizacion/5/estado')
      .set(comoRol('Recepcionista'))
      .send({ estado: 'alta' });
    expect(res.status).toBe(403);
  });
});

describe('Auxiliar', () => {
  test('mueve el estado del internamiento pero no escribe consultas', async () => {
    const app = crearApp();
    expect(
      (await request(app).put('/api/internamientos/cirugia/5/estado').set(comoRol('Auxiliar')).send({ estado: 'alta' })).status
    ).toBe(200);
    expect(
      (await request(app).post('/api/consultas').set(comoRol('Auxiliar')).send({ expediente_id: 1 })).status
    ).toBe(403);
  });
});

/**
 * Regresión de la auditoría (scripts/auditoria.js): `GET /api/empleados`
 * solo pedía sesión, así que recepción y auxiliares veían los correos y
 * teléfonos de todo el equipo. Lo necesita quien asigna personal médico
 * a un episodio, y nadie más.
 */
describe('Listado del equipo (datos de contacto del personal)', () => {
  test('Administrador y Veterinario sí lo leen', async () => {
    const app = crearApp();
    expect((await request(app).get('/api/empleados').set(comoClinica)).status).toBe(200);
    expect((await request(app).get('/api/empleados').set(comoRol('Veterinario'))).status).toBe(200);
  });

  test('Recepcionista y Auxiliar NO lo leen', async () => {
    const app = crearApp();
    expect((await request(app).get('/api/empleados').set(comoRol('Recepcionista'))).status).toBe(403);
    expect((await request(app).get('/api/empleados').set(comoRol('Auxiliar'))).status).toBe(403);
  });
});

/**
 * Otra regresión de la auditoría: crear o editar un servicio del catálogo
 * cambia los precios que facturan los recibos, y bastaba con estar
 * autenticado. Mismo criterio que inventario: solo el dueño.
 */
describe('Catálogo de servicios (lista de precios)', () => {
  test('Solo el dueño de la clínica cambia precios', async () => {
    const app = crearApp();
    const cuerpo = { nombre: 'Consulta general', categoria: 'Consulta', precio: 350 };
    expect((await request(app).post('/api/servicios-catalogo').set(comoClinica).send(cuerpo)).status).toBe(201);
    for (const rol of ['Veterinario', 'Recepcionista', 'Auxiliar']) {
      expect((await request(app).post('/api/servicios-catalogo').set(comoRol(rol)).send(cuerpo)).status).toBe(403);
    }
  });

  test('Quien cobra sí lee la lista; el auxiliar no factura', async () => {
    const app = crearApp();
    expect((await request(app).get('/api/servicios-catalogo').set(comoRol('Recepcionista'))).status).toBe(200);
    expect((await request(app).get('/api/servicios-catalogo').set(comoRol('Auxiliar'))).status).toBe(403);
  });
});

describe('Rol desconocido', () => {
  test('no hereda permisos: se le niega todo', async () => {
    const res = await request(crearApp()).get('/api/internamientos').set(comoRol('Practicante'));
    expect(res.status).toBe(403);
  });
});

describe('Validación del cambio de estado', () => {
  test('rechaza un estado que no existe', async () => {
    const res = await request(crearApp())
      .put('/api/internamientos/hospitalizacion/5/estado')
      .set(comoClinica)
      .send({ estado: 'curado' });
    expect(res.status).toBe(400);
  });

  test('rechaza un filtro de estado inválido en el tablero', async () => {
    const res = await request(crearApp())
      .get('/api/internamientos?estado=curado')
      .set(comoClinica);
    expect(res.status).toBe(400);
  });
});
