#!/usr/bin/env node
/**
 * Prueba de la auditoría automática (evidencia para Bases de Datos
 * Avanzadas).
 *
 *   node scripts/prueba-auditoria.js
 *
 * Hace cambios reales a través de la API con DOS sesiones distintas y
 * comprueba que la bitácora los atribuye a quien corresponde.
 *
 * Lo que verifica:
 *   1. `control` registra INSERT / UPDATE / DELETE de forma automática,
 *      sin que la aplicación escriba una sola línea de bitácora.
 *   2. `historial` guarda el valor ANTES y DESPUÉS de cada campo tocado.
 *   3. La identidad del empleado viaja desde el JWT hasta el trigger
 *      (AsyncLocalStorage → @app_empleado_id).
 *   4. Un cambio hecho por el dueño de la clínica queda con empleado NULL,
 *      porque no es un empleado: la bitácora no se inventa un autor.
 */

require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');

const API_BASE = process.env.API_BASE || 'http://localhost:4000/api';
const CLINICA_EMAIL = process.env.CLINICA_EMAIL || 'demo@anavet.local';
const CLINICA_PASSWORD = process.env.CLINICA_PASSWORD || 'DemoAnaVet2026!';
const EMP_PASSWORD = process.env.EMP_PASSWORD || 'Demo2026!';

const VERDE = '\x1b[32m', ROJO = '\x1b[31m', GRIS = '\x1b[90m', AMARILLO = '\x1b[33m', RESET = '\x1b[0m';

let fallos = 0;

async function pedir(metodo, ruta, { token, body } = {}) {
  const res = await fetch(API_BASE + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const texto = await res.text();
  let datos; try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  return { status: res.status, datos };
}

function afirmar(descripcion, condicion, detalle = '') {
  if (condicion) console.log(`  ${VERDE}✓${RESET} ${descripcion}`);
  else { fallos++; console.log(`  ${ROJO}✗ ${descripcion}${detalle ? ` — ${detalle}` : ''}${RESET}`); }
}

const titulo = (t) => console.log(`\n${AMARILLO}━━ ${t}${RESET}`);

async function main() {
  console.log('ANA-vet · prueba de la auditoría automática');

  const bd = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
  });

  const bitacoraDe = async (tabla, id) => {
    const [c] = await bd.query(
      'SELECT accion, empleado_id FROM control WHERE tabla=? AND registro_id=? ORDER BY id',
      [tabla, id]
    );
    const [h] = await bd.query(
      'SELECT campo, valor_antes, valor_despues, empleado_id FROM historial WHERE tabla=? AND registro_id=? ORDER BY id',
      [tabla, id]
    );
    return { control: c, historial: h };
  };

  // ── Sesiones ──────────────────────────────────────────────
  titulo('Sesiones');
  const admin = (await pedir('POST', '/clinicas/login', {
    body: { email: CLINICA_EMAIL, password: CLINICA_PASSWORD },
  })).datos?.token;
  if (!admin) { console.error(`${ROJO}No se pudo iniciar sesión. ¿Corriste seed-demo.js?${RESET}`); process.exit(1); }
  console.log(`  ${VERDE}✓${RESET} dueño de la clínica`);

  const empleados = (await pedir('GET', '/empleados', { token: admin })).datos;
  const vet = empleados.find((e) => e.rol_nombre === 'Veterinario');
  const tokenVet = (await pedir('POST', '/empleados/login', {
    body: { email: vet.email, password: EMP_PASSWORD },
  })).datos?.token;
  console.log(`  ${VERDE}✓${RESET} veterinario ${vet.nombre} (id ${vet.id})`);

  // ── 1 · Alta hecha por el veterinario ─────────────────────
  titulo('1 · INSERT atribuido al empleado que lo hizo');
  const tutores = (await pedir('GET', '/tutores', { token: admin })).datos;
  const nuevo = await pedir('POST', '/pacientes', {
    token: tokenVet,
    body: { tutor_id: tutores[0].id, nombre: `AUDITORÍA ${Date.now()}`, especie: 'Perro', sexo: 'Macho' },
  });
  const pacienteId = nuevo.datos.id;

  let b = await bitacoraDe('paciente', pacienteId);
  afirmar('El alta quedó registrada sola en `control`', b.control.length === 1 && b.control[0].accion === 'INSERT');
  afirmar(`Atribuida al veterinario (id ${vet.id})`, b.control[0]?.empleado_id === vet.id,
    `quedó empleado_id=${b.control[0]?.empleado_id}`);

  // ── 2 · Cambio de campo: valor antes y después ────────────
  titulo('2 · UPDATE con el detalle campo a campo');
  await pedir('PUT', `/pacientes/${pacienteId}`, {
    token: tokenVet,
    body: { tutor_id: tutores[0].id, nombre: 'AUDITORÍA renombrado', especie: 'Perro', sexo: 'Macho' },
  });

  b = await bitacoraDe('paciente', pacienteId);
  const cambioNombre = b.historial.find((h) => h.campo === 'nombre');
  afirmar('El cambio quedó en `historial`', Boolean(cambioNombre));
  afirmar('Guarda el valor anterior', String(cambioNombre?.valor_antes).startsWith('AUDITORÍA '),
    `antes="${cambioNombre?.valor_antes}"`);
  afirmar('Guarda el valor nuevo', cambioNombre?.valor_despues === 'AUDITORÍA renombrado',
    `después="${cambioNombre?.valor_despues}"`);
  afirmar('Con el autor correcto', cambioNombre?.empleado_id === vet.id);

  // ── 3 · Cambio del dueño: sin empleado ────────────────────
  titulo('3 · Cambio del dueño de la clínica: sin empleado, no inventado');
  await pedir('PUT', `/pacientes/${pacienteId}`, {
    token: admin,
    body: { tutor_id: tutores[0].id, nombre: 'AUDITORÍA por el dueño', especie: 'Perro', sexo: 'Macho' },
  });

  b = await bitacoraDe('paciente', pacienteId);
  const ultimo = b.historial[b.historial.length - 1];
  afirmar('Se registró el cambio', ultimo?.valor_despues === 'AUDITORÍA por el dueño');
  afirmar('Sin empleado asignado (el dueño no es empleado)', ultimo?.empleado_id === null,
    `quedó empleado_id=${ultimo?.empleado_id}`);

  // ── 4 · Baja ──────────────────────────────────────────────
  titulo('4 · DELETE registrado');
  await pedir('DELETE', `/pacientes/${pacienteId}`, { token: admin });
  b = await bitacoraDe('paciente', pacienteId);
  afirmar('La baja quedó en `control`', b.control.some((c) => c.accion === 'DELETE'));
  afirmar('La bitácora sobrevive al registro borrado', b.control.length >= 3,
    `${b.control.length} operaciones registradas`);

  // ── 5 · Estado del internamiento ──────────────────────────
  titulo('5 · Cambio de estado de un internamiento');
  const tablero = (await pedir('GET', '/internamientos', { token: tokenVet })).datos;
  const episodio = tablero.episodios.find((e) => e.estado === 'en_proceso');
  if (episodio) {
    await pedir('PUT', `/internamientos/${episodio.tipo}/${episodio.id}/estado`, {
      token: tokenVet, body: { estado: 'recuperacion' },
    });
    const be = await bitacoraDe(episodio.tipo, episodio.id);
    const cambioEstado = be.historial.filter((h) => h.campo === 'estado').pop();
    afirmar('El cambio de estado quedó auditado', Boolean(cambioEstado));
    afirmar('De en_proceso a recuperacion',
      cambioEstado?.valor_antes === 'en_proceso' && cambioEstado?.valor_despues === 'recuperacion',
      `${cambioEstado?.valor_antes} → ${cambioEstado?.valor_despues}`);
    afirmar('Atribuido al veterinario', cambioEstado?.empleado_id === vet.id);

    // Se deja como estaba
    await pedir('PUT', `/internamientos/${episodio.tipo}/${episodio.id}/estado`, {
      token: tokenVet, body: { estado: 'en_proceso' },
    });
  } else {
    afirmar('Hay un internamiento en proceso para probar', false, 'corre seed-demo.js');
  }

  // ── Limpieza ──────────────────────────────────────────────
  await bd.query("DELETE FROM historial WHERE valor_despues LIKE 'AUDITORÍA%' OR valor_antes LIKE 'AUDITORÍA%'");
  await bd.query('DELETE FROM control WHERE tabla=? AND registro_id=?', ['paciente', pacienteId]);
  await bd.end();

  const color = fallos === 0 ? VERDE : ROJO;
  console.log(`\n${color}═══════════════════════════════════════════════${RESET}`);
  console.log(`${color}  ${fallos === 0 ? 'La auditoría registra qué cambió y quién lo hizo' : `${fallos} comprobaciones fallidas`}${RESET}`);
  console.log(`${color}═══════════════════════════════════════════════${RESET}`);
  process.exit(fallos === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`${ROJO}✗ ERROR: ${err.message}${RESET}`);
  process.exit(1);
});
