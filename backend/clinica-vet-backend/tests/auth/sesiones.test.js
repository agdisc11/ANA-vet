const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { crearVerificadorSesion, alSegundo } = require('../../src/auth/sesiones');
const { authMiddleware, registrarVerificadorSesion } = require('../../src/middleware/authMiddleware');

const T0 = new Date('2026-12-01T12:00:00Z');
const seg = (d) => Math.floor(d.getTime() / 1000);

function verificadorCon(filas, { reloj = () => T0.getTime() } = {}) {
  const query = jest.fn(async (sql) => (sql.includes('FROM clinicas WHERE') ? filas.clinica : filas.empleado));
  return { verificar: crearVerificadorSesion({ query, reloj }), query };
}

describe('verificador de sesión', () => {
  test('cuenta activa sin restricción: válida', async () => {
    const { verificar } = verificadorCon({ clinica: [{ activa: 1, sesion_valida_desde: null }] });
    expect(await verificar({ tipo: 'clinica', id: 4, iat: seg(T0) })).toBe(true);
  });

  test('token emitido antes de cambiar la contraseña: inválido; después: válido', async () => {
    const desde = new Date('2026-12-01T12:00:10Z');
    const { verificar } = verificadorCon({ empleado: [{ activa: 1, sesion_valida_desde: desde }] });
    expect(await verificar({ tipo: 'empleado', id: 10, iat: seg(desde) - 1 })).toBe(false);
    expect(await verificar({ tipo: 'empleado', id: 10, iat: seg(desde) })).toBe(true);
  });

  test('empleado dado de baja, clínica suspendida o cuenta borrada: inválido', async () => {
    expect(await verificadorCon({ empleado: [{ activa: 0, sesion_valida_desde: null }] })
      .verificar({ tipo: 'empleado', id: 10, iat: seg(T0) })).toBe(false);
    expect(await verificadorCon({ empleado: [] }).verificar({ tipo: 'empleado', id: 99, iat: seg(T0) })).toBe(false);
    expect(await verificadorCon({ clinica: [{ activa: 0, sesion_valida_desde: null }] })
      .verificar({ tipo: 'clinica', id: 4, iat: seg(T0) })).toBe(false);
  });

  test('guarda el resultado 15 s para no consultar la base en cada petición', async () => {
    let ahora = T0.getTime();
    const { verificar, query } = verificadorCon({ clinica: [{ activa: 1, sesion_valida_desde: null }] }, { reloj: () => ahora });
    await verificar({ tipo: 'clinica', id: 4, iat: seg(T0) });
    await verificar({ tipo: 'clinica', id: 4, iat: seg(T0) });
    expect(query).toHaveBeenCalledTimes(1);
    ahora += 16_000;
    await verificar({ tipo: 'clinica', id: 4, iat: seg(T0) });
    expect(query).toHaveBeenCalledTimes(2);
  });

  test('un token más nuevo que lo guardado vuelve a leer (reactivado entra de inmediato)', async () => {
    let ahora = T0.getTime();
    const filas = { empleado: [{ activa: 0, sesion_valida_desde: null }] };
    const { verificar, query } = verificadorCon(filas, { reloj: () => ahora });
    expect(await verificar({ tipo: 'empleado', id: 10, iat: seg(T0) })).toBe(false); // dado de baja
    filas.empleado = [{ activa: 1, sesion_valida_desde: null }];                      // lo reactivan
    ahora += 3000;                                                                    // dentro de los 15 s
    expect(await verificar({ tipo: 'empleado', id: 10, iat: seg(T0) + 3 })).toBe(true); // inicia sesión de nuevo
    expect(query).toHaveBeenCalledTimes(2);
  });

  test('alSegundo recorta milisegundos (los JWT van en segundos)', () => {
    expect(alSegundo(new Date('2026-12-01T12:00:00.987Z')).toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });
});

describe('authMiddleware con verificador', () => {
  const app = express();
  app.get('/privado', authMiddleware, (req, res) => res.json({ ok: true, id: req.user.id }));
  afterEach(() => registrarVerificadorSesion(null));

  const token = (extra = {}) => jwt.sign({ id: 10, tipo: 'empleado', clinica_id: 4, ...extra }, process.env.JWT_SECRET);

  test('sesión revocada: 401 con mensaje claro', async () => {
    registrarVerificadorSesion(async () => false);
    const res = await request(app).get('/privado').set('Authorization', `Bearer ${token()}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/ya no es válida/);
  });

  test('sesión vigente: pasa', async () => {
    registrarVerificadorSesion(async (u) => u.id === 10);
    await request(app).get('/privado').set('Authorization', `Bearer ${token()}`).expect(200, { ok: true, id: 10 });
  });

  test('rechaza tokens con otro algoritmo (alg: none)', async () => {
    const sinFirma = jwt.sign({ id: 10, tipo: 'clinica', clinica_id: 4 }, null, { algorithm: 'none' });
    await request(app).get('/privado').set('Authorization', `Bearer ${sinFirma}`).expect(401);
  });
});
