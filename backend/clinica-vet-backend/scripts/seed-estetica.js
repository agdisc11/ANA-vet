#!/usr/bin/env node
/**
 * Datos demo del módulo Estética, sembrados POR LA API (prueba de humo).
 *
 *   node scripts/seed-estetica.js            (usa la clínica demo de seed-demo.js)
 *
 * Crea una estilista (si la clínica no tiene) y cinco visitas de HOY en
 * distintos estados: recibidas, en proceso, lista con hallazgo para el
 * veterinario y entregada. Idempotente: si ya hay visitas hoy, no hace nada.
 *
 * seed-demo.js lo llama al final; también sirve suelto para bases que ya
 * se sembraron antes de que existiera Estética.
 */

const API_BASE = process.env.API_BASE || 'http://localhost:4000/api';
const CLINICA_EMAIL = process.env.CLINICA_EMAIL || 'demo@anavet.local';
const CLINICA_PASSWORD = process.env.CLINICA_PASSWORD || 'DemoAnaVet2026!';
const EMP_PASSWORD = process.env.EMP_PASSWORD || 'Demo2026!';

const ESTILISTA = { nombre: 'Daniela', apellidos: 'Ortiz Campos', telefono: '5544101025' };

// paciente (por nombre), servicios, estado final y detalles de la visita
const VISITAS = [
  { paciente: 'Firulais', hora: '09:00', servicios: ['bano', 'unas'], estado: 'entregado', precio: 350, comportamiento: 'tranquilo' },
  {
    paciente: 'Nina', hora: '09:30', servicios: ['bano', 'corte_higienico', 'oidos'], estado: 'listo', precio: 420,
    indicaciones: 'Moño rosa y perfume suave',
    hallazgos: 'Otitis leve en oído izquierdo: cerumen oscuro y mal olor. Revisar antes de la entrega.',
  },
  { paciente: 'Max', hora: '10:15', servicios: ['deslanado', 'bano'], estado: 'en_proceso', precio: 550, comportamiento: 'nervioso', indicaciones: 'Usar bozal para secado' },
  { paciente: 'Pelusa', hora: '11:00', servicios: ['cepillado', 'unas'], estado: 'recibido', precio: 300, indicaciones: 'Quitar nudos del pecho, no rapar' },
  {
    paciente: 'Toby', hora: '11:20', servicios: ['bano_antipulgas', 'oidos'], estado: 'recibido', precio: 380,
    hallazgos: 'Pulgas abundantes en lomo y base de la cola.',
  },
];

const CAMINO = { recibido: [], en_proceso: ['en_proceso'], listo: ['en_proceso', 'listo'], entregado: ['en_proceso', 'listo', 'entregado'] };

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Siembra con la función `api` ya autenticada como clínica. */
async function sembrarEstetica({ api, log = console.log, dominio }) {
  const hoy = hoyISO();
  const previas = await api('GET', `/estetica?desde=${hoy}&hasta=${hoy}`);
  if (previas.length) {
    log(`  Ya hay ${previas.length} visitas de estética hoy; no se siembra de nuevo.`);
    return { estilista: null, visitas: 0 };
  }

  const roles = await api('GET', '/roles');
  const rolEstilista = roles.find((r) => r.nombre === 'Estilista');
  if (!rolEstilista) throw new Error('La clínica no tiene el rol Estilista: aplica la migración 2026-11-29_create_estetica.sql');

  const empleados = await api('GET', '/empleados');
  let estilista = empleados.find((e) => e.rol_id === rolEstilista.id || e.rol === 'Estilista' || e.rol_nombre === 'Estilista');
  let email = estilista?.email;
  if (!estilista) {
    email = `daniela.ortiz@${dominio}`;
    const r = await api('POST', '/empleados', {
      ...ESTILISTA, rol_id: rolEstilista.id, generar_correo: false, email, password: EMP_PASSWORD,
    });
    estilista = { id: r.empleado_id };
    log(`  · Estilista: ${ESTILISTA.nombre} ${ESTILISTA.apellidos} <${email}>`);
  }

  const pacientes = await api('GET', '/pacientes');
  let n = 0;
  for (const v of VISITAS) {
    const p = pacientes.find((x) => x.nombre === v.paciente);
    if (!p) continue;
    const { id } = await api('POST', '/estetica', {
      paciente_id: p.id, empleado_id: estilista.id, fecha: hoy, hora_ingreso: v.hora,
      servicios: v.servicios, precio: v.precio, comportamiento: v.comportamiento ?? null,
      indicaciones: v.indicaciones ?? null, hallazgos: v.hallazgos ?? null,
    });
    for (const estado of CAMINO[v.estado]) await api('PUT', `/estetica/${id}/estado`, { estado });
    log(`  · ${v.paciente}: ${v.servicios.join(', ')} (${v.estado})`);
    n += 1;
  }
  return { estilista: email, visitas: n };
}

module.exports = { sembrarEstetica };

// Uso suelto: inicia sesión como la clínica demo y siembra.
if (require.main === module) {
  (async () => {
    let token = null;
    const api = async (method, path, body) => {
      const res = await fetch(API_BASE + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const texto = await res.text();
      const datos = texto ? JSON.parse(texto) : null;
      if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${datos?.error ?? texto}`);
      return datos;
    };
    const sesion = await api('POST', '/clinicas/login', { email: CLINICA_EMAIL, password: CLINICA_PASSWORD });
    token = sesion.token;
    const dominio = `${String(sesion.clinica.nombre).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24)}.mx`;
    console.log('Vai-Vet · seed de estética');
    const r = await sembrarEstetica({ api, dominio });
    console.log(`  Visitas creadas: ${r.visitas}${r.estilista ? `  ·  Estilista: ${r.estilista} / ${EMP_PASSWORD}` : ''}`);
  })().catch((e) => { console.error('✗', e.message); process.exit(1); });
}
