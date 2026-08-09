#!/usr/bin/env node
/**
 * Auditoría end-to-end contra la API real.
 *
 * Comprueba tres cosas que los tests unitarios no pueden ver porque no
 * tocan MySQL ni la pila HTTP completa:
 *
 *   1. RBAC — cada rol solo alcanza lo suyo (fuga de permisos).
 *   2. Multi-tenant — una clínica no ve ni modifica datos de otra
 *      (fuga de datos entre inquilinos, la peor de todas en un SaaS).
 *   3. Flujos nuevos — máquina de estados del internamiento, expediente
 *      activo y tipo de cita, de punta a punta.
 *
 * Uso (con el backend levantado y la demo sembrada):
 *   node scripts/auditoria.js
 *
 * Variables: API_BASE, CLINICA_EMAIL, CLINICA_PASSWORD, EMP_PASSWORD
 * (los mismos valores por defecto que seed-demo.js).
 *
 * Sale con código 1 si algo falla, para poder encadenarlo en CI.
 */

const API_BASE = process.env.API_BASE || 'http://localhost:4000/api';
const CLINICA_EMAIL = process.env.CLINICA_EMAIL || 'demo@anavet.local';
const CLINICA_PASSWORD = process.env.CLINICA_PASSWORD || 'DemoAnaVet2026!';
const EMP_PASSWORD = process.env.EMP_PASSWORD || 'Demo2026!';

// Segunda clínica: existe solo para probar el aislamiento multi-tenant.
const OTRA_EMAIL = 'intruso@anavet.local';
const OTRA_PASSWORD = 'Intruso2026!';

const VERDE = '\x1b[32m', ROJO = '\x1b[31m', GRIS = '\x1b[90m', AMARILLO = '\x1b[33m', RESET = '\x1b[0m';

let fallos = 0;
let pruebas = 0;

async function pedir(metodo, ruta, { token, body } = {}) {
  const res = await fetch(API_BASE + ruta, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const texto = await res.text();
  let datos;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  return { status: res.status, datos };
}

/** @param {number|number[]} esperado */
function comprobar(descripcion, obtenido, esperado) {
  pruebas++;
  const ok = Array.isArray(esperado) ? esperado.includes(obtenido) : obtenido === esperado;
  if (ok) {
    console.log(`  ${VERDE}✓${RESET} ${descripcion} ${GRIS}[${obtenido}]${RESET}`);
  } else {
    fallos++;
    console.log(`  ${ROJO}✗ ${descripcion} → esperado ${esperado}, obtenido ${obtenido}${RESET}`);
  }
  return ok;
}

function afirmar(descripcion, condicion, detalle = '') {
  pruebas++;
  if (condicion) {
    console.log(`  ${VERDE}✓${RESET} ${descripcion}`);
  } else {
    fallos++;
    console.log(`  ${ROJO}✗ ${descripcion}${detalle ? ` — ${detalle}` : ''}${RESET}`);
  }
  return condicion;
}

const titulo = (t) => console.log(`\n${AMARILLO}━━ ${t}${RESET}`);

/**
 * Borra por SQL lo que la auditoría creó y la API no permite eliminar
 * (historia clínica). Se filtra por el prefijo "AUDITORÍA" que llevan
 * todos los registros de prueba, así que nunca toca datos reales.
 */
async function limpiarPorSql() {
  require('dotenv').config({ quiet: true });
  const mysql = require('mysql2/promise');
  const c = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
  });
  try {
    let n = 0;
    for (const sql of [
      "DELETE FROM cirugia WHERE procedimiento LIKE 'AUDITORÍA%'",
      "DELETE FROM hospitalizacion WHERE historia_clinica LIKE 'AUDITORÍA%'",
      "DELETE FROM consulta WHERE motivo LIKE 'AUDITORÍA%'",
      "DELETE FROM inventario WHERE nombre LIKE 'AUDITORÍA%'",
      "DELETE FROM servicio_catalogo WHERE nombre LIKE 'AUDITORÍA%'",
      "DELETE FROM cita WHERE motivo LIKE 'AUDITORÍA%'",
    ]) {
      const [r] = await c.query(sql);
      n += r.affectedRows;
    }
    return n;
  } finally {
    await c.end();
  }
}

// ─────────────────────────────────────────────────────────────
// Matriz RBAC: qué debe poder hacer cada rol.
// 403 = bloqueado a propósito. 200/201 = permitido.
// Se evita cualquier petición destructiva sobre los datos de la demo.
// ─────────────────────────────────────────────────────────────
const MATRIZ = [
  // [descripción,                        método, ruta,                        body,  admin, vet,  recep, aux]
  ['GET  agenda',                          'GET',  '/citas',                    null,  200,   200,  200,   200],
  ['POST agendar cita',                    'POST', '/citas',                    'cita', 201,  201,  201,   403],
  ['GET  pacientes',                       'GET',  '/pacientes',                null,  200,   200,  200,   200],
  ['GET  tutores',                         'GET',  '/tutores',                  null,  200,   200,  200,   200],
  ['GET  tablero internamiento',           'GET',  '/internamientos',           null,  200,   200,  200,   200],
  ['GET  consultas (lectura clínica)',     'GET',  '/consultas/all',            null,  200,   200,  200,   200],
  ['POST consulta (escritura clínica)',    'POST', '/consultas',                'cons', 200,  200,  403,   403],
  ['GET  vacunas',                         'GET',  '/vacunas/all',              null,  200,   200,  200,   200],
  ['GET  reportes PDF',                    'GET',  '/reports/general',          null,  200,   200,  403,   403],
  ['GET  inventario',                      'GET',  '/inventario',               null,  200,   200,  200,   200],
  ['POST alta de producto (inventario)',   'POST', '/inventario',               'prod', 201,  403,  403,   403],
  ['GET  catálogo de servicios',           'GET',  '/servicios-catalogo',       null,  200,   200,  200,   403],
  ['POST servicio (cambia precios)',       'POST', '/servicios-catalogo',       'serv', 201,  403,  403,   403],
  ['GET  recordatorios',                   'GET',  '/recordatorios',            null,  200,   200,  200,   200],
  ['GET  búsqueda global',                 'GET',  '/buscar?q=fir',             null,  200,   200,  200,   200],
  // El listado del equipo trae correos y teléfonos: solo quien asigna
  // personal médico a un episodio (Administrador y Veterinario).
  ['GET  empleados',                       'GET',  '/empleados',                null,  200,   200,  403,   403],
  ['GET  roles',                           'GET',  '/roles',                    null,  200,   403,  403,   403],
];

async function main() {
  console.log(`ANA-vet · auditoría de permisos y aislamiento`);
  console.log(`${GRIS}  API: ${API_BASE}${RESET}`);

  // ── Sesiones ────────────────────────────────────────────────
  titulo('Sesiones');
  const login = await pedir('POST', '/clinicas/login', {
    body: { email: CLINICA_EMAIL, password: CLINICA_PASSWORD },
  });
  if (login.status !== 200) {
    console.error(`${ROJO}No se pudo iniciar sesión como clínica. ¿Corriste seed-demo.js?${RESET}`);
    console.error(login.datos);
    process.exit(1);
  }
  const admin = login.token = login.datos.token;
  const clinicaId = login.datos.clinica.id;
  console.log(`  ${VERDE}✓${RESET} Admin (clínica ${clinicaId})`);

  const empleados = (await pedir('GET', '/empleados', { token: admin })).datos;
  const tokenDeRol = {};
  for (const rol of ['Veterinario', 'Recepcionista', 'Auxiliar']) {
    const emp = empleados.find((e) => e.rol_nombre === rol);
    if (!emp) {
      console.error(`${ROJO}Falta un empleado con rol ${rol}. Corre seed-demo.js.${RESET}`);
      process.exit(1);
    }
    const r = await pedir('POST', '/empleados/login', {
      body: { email: emp.email, password: EMP_PASSWORD },
    });
    if (r.status !== 200) {
      console.error(`${ROJO}No se pudo iniciar sesión como ${rol} (${emp.email}).${RESET}`);
      process.exit(1);
    }
    tokenDeRol[rol] = r.datos.token;
    console.log(`  ${VERDE}✓${RESET} ${rol.padEnd(14)} ${GRIS}${emp.email}${RESET}`);
  }

  // Datos reales de la clínica para armar los cuerpos de prueba.
  // Hace falta un paciente CON expediente: si se toma el primero de la
  // lista y resulta que no tiene, todas las escrituras clínicas fallan
  // con 400 por expediente_id undefined y las pruebas dejan de medir lo
  // que dicen medir.
  const pacientes = (await pedir('GET', '/pacientes', { token: admin })).datos;
  let paciente = null;
  let expedienteId = null;
  for (const p of pacientes) {
    const exps = (await pedir('GET', `/expedientes/${p.id}`, { token: admin })).datos;
    if (Array.isArray(exps) && exps.length > 0) {
      paciente = p;
      expedienteId = exps[0].id;
      break;
    }
  }
  if (!expedienteId) {
    console.error(`${ROJO}Ningún paciente tiene expediente. Corre seed-demo.js.${RESET}`);
    process.exit(1);
  }
  console.log(`  ${GRIS}paciente de pruebas: ${paciente.nombre} (expediente ${expedienteId})${RESET}`);

  const cuerpos = {
    cita: () => ({
      paciente_id: paciente.id,
      fecha: '2026-12-15',
      // Hora distinta por llamada: evita el 409 por traslape entre roles
      hora_inicio: `${String(8 + (pruebas % 10)).padStart(2, '0')}:00`,
      duracion_min: 30,
      tipo: 'consulta',
      motivo: 'AUDITORÍA — cita de prueba',
    }),
    cons: () => ({ expediente_id: expedienteId, motivo: 'AUDITORÍA — consulta de prueba' }),
    prod: () => ({ nombre: `AUDITORÍA producto ${Date.now()}`, stock: 1, stock_minimo: 0, precio: 1, unidad: 'pieza' }),
    serv: () => ({ nombre: `AUDITORÍA servicio ${Date.now()}`, categoria: 'Consulta', precio: 1 }),
  };

  // ── 1 · Sin sesión ──────────────────────────────────────────
  titulo('1 · Sin sesión: nada debe responder 200');
  for (const ruta of ['/pacientes', '/tutores', '/citas', '/internamientos', '/consultas/all', '/empleados', '/reports/general']) {
    const r = await pedir('GET', ruta);
    comprobar(`GET ${ruta} sin token`, r.status, 401);
  }
  const tokenBasura = 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MSwidGlwbyI6ImNsaW5pY2EiLCJjbGluaWNhX2lkIjo5OTl9.firma-invalida';
  comprobar('GET /pacientes con token falsificado', (await pedir('GET', '/pacientes', { token: tokenBasura })).status, 401);

  // ── 2 · Matriz RBAC ─────────────────────────────────────────
  titulo('2 · Permisos por rol');
  const tokens = { admin, Veterinario: tokenDeRol.Veterinario, Recepcionista: tokenDeRol.Recepcionista, Auxiliar: tokenDeRol.Auxiliar };
  const columnas = [['Administrador', 'admin', 4], ['Veterinario', 'Veterinario', 5], ['Recepcionista', 'Recepcionista', 6], ['Auxiliar', 'Auxiliar', 7]];

  for (const [etiqueta, clave, col] of columnas) {
    console.log(`${GRIS}  · ${etiqueta}${RESET}`);
    for (const fila of MATRIZ) {
      const [desc, metodo, ruta, cuerpo] = fila;
      const esperado = fila[col];
      const r = await pedir(metodo, ruta, {
        token: tokens[clave],
        body: cuerpo ? cuerpos[cuerpo]() : undefined,
      });
      comprobar(`    ${desc}`, r.status, esperado);
    }
  }

  // ── 3 · Aislamiento multi-tenant ────────────────────────────
  titulo('3 · Aislamiento entre clínicas (multi-tenant)');
  await pedir('POST', '/clinicas/registro', {
    body: { nombre: 'Clínica Intrusa (auditoría)', email: OTRA_EMAIL, password: OTRA_PASSWORD },
  });
  const otra = (await pedir('POST', '/clinicas/login', {
    body: { email: OTRA_EMAIL, password: OTRA_PASSWORD },
  })).datos?.token;
  afirmar('La segunda clínica inicia sesión', !!otra);

  const susPacientes = (await pedir('GET', '/pacientes', { token: otra })).datos;
  afirmar('No ve los pacientes de la otra clínica', Array.isArray(susPacientes) && susPacientes.length === 0,
    `devolvió ${susPacientes?.length} pacientes`);

  const susTutores = (await pedir('GET', '/tutores', { token: otra })).datos;
  afirmar('No ve los tutores de la otra clínica', Array.isArray(susTutores) && susTutores.length === 0,
    `devolvió ${susTutores?.length} tutores`);

  const suTablero = (await pedir('GET', '/internamientos', { token: otra })).datos;
  afirmar('No ve el internamiento de la otra clínica',
    Array.isArray(suTablero?.episodios) && suTablero.episodios.length === 0,
    `devolvió ${suTablero?.episodios?.length} episodios`);

  comprobar('GET  paciente ajeno por id', (await pedir('GET', `/pacientes/${paciente.id}`, { token: otra })).status, [403, 404]);
  comprobar('GET  expediente ajeno', (await pedir('GET', `/expedientes/${paciente.id}`, { token: otra })).status, [200, 403, 404]);

  const expAjeno = (await pedir('GET', `/expedientes/${paciente.id}`, { token: otra })).datos;
  afirmar('El expediente ajeno llega vacío aunque responda 200',
    !Array.isArray(expAjeno) || expAjeno.length === 0, `devolvió ${expAjeno?.length} expedientes`);

  comprobar('POST consulta sobre expediente ajeno', (await pedir('POST', '/consultas', {
    token: otra, body: { expediente_id: expedienteId, motivo: 'INTRUSIÓN' },
  })).status, [403, 404]);

  comprobar('POST hospitalización sobre expediente ajeno', (await pedir('POST', '/hospitalizaciones', {
    token: otra, body: { expediente_id: expedienteId, fecha_ingreso: '2026-08-09' },
  })).status, [403, 404]);

  comprobar('POST cita sobre paciente ajeno', (await pedir('POST', '/citas', {
    token: otra, body: { paciente_id: paciente.id, fecha: '2026-12-20', hora_inicio: '10:00' },
  })).status, [400, 403, 404]);

  comprobar('POST expediente/activo sobre paciente ajeno', (await pedir('POST', '/expedientes/activo', {
    token: otra, body: { paciente_id: paciente.id },
  })).status, [403, 404]);

  comprobar('DELETE paciente ajeno', (await pedir('DELETE', `/pacientes/${paciente.id}`, { token: otra })).status, [403, 404]);

  // El paciente debe seguir vivo tras los intentos de intrusión
  comprobar('El paciente sigue existiendo tras los intentos', (await pedir('GET', `/pacientes/${paciente.id}`, { token: admin })).status, 200);

  // ── 4 · Máquina de estados del internamiento ────────────────
  titulo('4 · Internamiento: estados y transiciones');
  const tablero = (await pedir('GET', '/internamientos', { token: admin })).datos;
  afirmar('El tablero devuelve episodios', tablero.episodios.length > 0, `${tablero.episodios.length}`);
  afirmar('Unifica hospitalizaciones y cirugías',
    new Set(tablero.episodios.map((e) => e.tipo)).size === 2,
    `tipos: ${[...new Set(tablero.episodios.map((e) => e.tipo))].join(', ')}`);
  afirmar('Los conteos por estado cuadran con el total',
    Object.values(tablero.conteos).reduce((a, b) => a + b, 0) === tablero.episodios.length,
    `conteos=${JSON.stringify(tablero.conteos)} vs ${tablero.episodios.length} episodios`);

  for (const estado of ['programado', 'en_proceso', 'recuperacion', 'alta']) {
    const r = await pedir('GET', `/internamientos?estado=${estado}`, { token: admin });
    const todosDelEstado = r.datos.episodios.every((e) => e.estado === estado);
    afirmar(`Filtro estado=${estado} devuelve solo ese estado (${r.datos.episodios.length})`, todosDelEstado);
  }

  comprobar('Filtro con estado inventado → 400', (await pedir('GET', '/internamientos?estado=curado', { token: admin })).status, 400);
  comprobar('Tipo de internamiento inventado → 400/404', (await pedir('PUT', '/internamientos/empleados/1/estado', {
    token: admin, body: { estado: 'alta' },
  })).status, [400, 404]);

  // Se crea un episodio DESECHABLE para recorrer la máquina de estados.
  // Mutar uno de la demo dejaría la siembra alterada y haría que la
  // segunda corrida de la auditoría ya no encontrara un "programado".
  const cxPrueba = await pedir('POST', '/cirugias', {
    token: admin,
    body: {
      expediente_id: expedienteId,
      fecha: '2026-12-01',
      procedimiento: 'AUDITORÍA — recorrido de estados',
      estado: 'programado',
    },
  });
  if (afirmar('Se crea un episodio de prueba en estado programado', cxPrueba.status === 200, `status=${cxPrueba.status}`)) {
    const ruta = `/internamientos/cirugia/${cxPrueba.datos.id}/estado`;
    comprobar('programado → alta (salto inválido) rechazado', (await pedir('PUT', ruta, { token: admin, body: { estado: 'alta' } })).status, 400);
    comprobar('programado → en_proceso permitido', (await pedir('PUT', ruta, { token: admin, body: { estado: 'en_proceso' } })).status, 200);
    comprobar('en_proceso → recuperacion permitido', (await pedir('PUT', ruta, { token: admin, body: { estado: 'recuperacion' } })).status, 200);
    comprobar('recuperacion → recuperacion (a sí mismo) rechazado', (await pedir('PUT', ruta, { token: admin, body: { estado: 'recuperacion' } })).status, 400);
    comprobar('recuperacion → en_proceso (recaída) permitido', (await pedir('PUT', ruta, { token: admin, body: { estado: 'en_proceso' } })).status, 200);
    comprobar('en_proceso → recuperacion de vuelta', (await pedir('PUT', ruta, { token: admin, body: { estado: 'recuperacion' } })).status, 200);
    comprobar('recuperacion → alta permitido', (await pedir('PUT', ruta, { token: admin, body: { estado: 'alta' } })).status, 200);
    comprobar('alta → en_proceso (estado final) rechazado', (await pedir('PUT', ruta, { token: admin, body: { estado: 'en_proceso' } })).status, 400);
    comprobar('alta → alta (estado final) rechazado', (await pedir('PUT', ruta, { token: admin, body: { estado: 'alta' } })).status, 400);

    const trasAlta = (await pedir('GET', '/internamientos', { token: admin })).datos
      .episodios.find((e) => e.tipo === 'cirugia' && e.id === cxPrueba.datos.id);
    afirmar('Al dar de alta se sella fecha_alta automáticamente', !!trasAlta?.fecha_alta, `fecha_alta=${trasAlta?.fecha_alta}`);
  }

  comprobar('Recepcionista NO mueve el estado', (await pedir('PUT', `/internamientos/hospitalizacion/${tablero.episodios[0].id}/estado`, {
    token: tokenDeRol.Recepcionista, body: { estado: 'alta' },
  })).status, 403);

  comprobar('Otra clínica NO mueve el estado de un episodio ajeno',
    (await pedir('PUT', `/internamientos/${tablero.episodios[0].tipo}/${tablero.episodios[0].id}/estado`, {
      token: otra, body: { estado: 'alta' },
    })).status, [403, 404]);

  // ── 5 · Persistencia de fecha_alta en el alta manual ────────
  titulo('5 · Hospitalización: fecha_alta se guarda (bug corregido)');
  const hosp = await pedir('POST', '/hospitalizaciones', {
    token: admin,
    body: {
      expediente_id: expedienteId,
      fecha_ingreso: '2026-08-01',
      fecha_alta: '2026-08-06',
      tipo_alta: 'Curación',
      estado: 'alta',
      historia_clinica: 'AUDITORÍA — comprobación de fecha_alta',
    },
  });
  comprobar('POST hospitalización con fecha_alta', hosp.status, 200);
  const delExpediente = (await pedir('GET', `/hospitalizaciones/${expedienteId}`, { token: admin })).datos;
  const creada = delExpediente.find((h) => h.id === hosp.datos.id);
  afirmar('fecha_alta persistió (antes se perdía en silencio)', !!creada?.fecha_alta, `fecha_alta=${creada?.fecha_alta}`);
  afirmar('estado persistió', creada?.estado === 'alta', `estado=${creada?.estado}`);

  // ── 6 · Expediente activo (atender en un clic) ──────────────
  titulo('6 · Expediente activo');
  const activo1 = await pedir('POST', '/expedientes/activo', { token: admin, body: { paciente_id: paciente.id } });
  comprobar('POST /expedientes/activo', activo1.status, 200);
  afirmar('Reutiliza el expediente existente en vez de crear otro', activo1.datos.creado === false,
    `creado=${activo1.datos.creado}`);

  const antes = (await pedir('GET', `/expedientes/${paciente.id}`, { token: admin })).datos.length;
  await pedir('POST', '/expedientes/activo', { token: admin, body: { paciente_id: paciente.id } });
  const despues = (await pedir('GET', `/expedientes/${paciente.id}`, { token: admin })).datos.length;
  afirmar('Llamarlo dos veces no duplica expedientes', antes === despues, `${antes} → ${despues}`);

  // Paciente nuevo y sin expediente: debe crearse uno solo
  const tutorId = (await pedir('GET', '/tutores', { token: admin })).datos[0].id;
  const nuevoPac = await pedir('POST', '/pacientes', {
    token: admin,
    body: { tutor_id: tutorId, nombre: `AUDITORÍA ${Date.now()}`, especie: 'Perro', sexo: 'Macho' },
  });
  const activo2 = await pedir('POST', '/expedientes/activo', { token: admin, body: { paciente_id: nuevoPac.datos.id } });
  afirmar('Abre expediente nuevo si el paciente no tenía', activo2.datos?.creado === true, `creado=${activo2.datos?.creado}`);

  comprobar('Recepcionista NO puede abrir expediente', (await pedir('POST', '/expedientes/activo', {
    token: tokenDeRol.Recepcionista, body: { paciente_id: paciente.id },
  })).status, 403);

  // ── 7 · Tipo de cita ────────────────────────────────────────
  titulo('7 · Agenda: tipo de cita');
  const citaVac = await pedir('POST', '/citas', {
    token: admin,
    body: { paciente_id: paciente.id, fecha: '2026-12-16', hora_inicio: '09:00', duracion_min: 15, tipo: 'vacunacion', motivo: 'AUDITORÍA' },
  });
  comprobar('POST cita con tipo=vacunacion', citaVac.status, 201);
  const leida = (await pedir('GET', `/citas/${citaVac.datos.id}`, { token: admin })).datos;
  afirmar('El tipo persiste y se devuelve', leida?.tipo === 'vacunacion', `tipo=${leida?.tipo}`);

  const sinTipo = await pedir('POST', '/citas', {
    token: admin,
    body: { paciente_id: paciente.id, fecha: '2026-12-16', hora_inicio: '09:30' },
  });
  const leidaSinTipo = (await pedir('GET', `/citas/${sinTipo.datos.id}`, { token: admin })).datos;
  afirmar('Sin tipo cae a "consulta" por defecto', leidaSinTipo?.tipo === 'consulta', `tipo=${leidaSinTipo?.tipo}`);

  comprobar('Tipo inventado → 400', (await pedir('POST', '/citas', {
    token: admin,
    body: { paciente_id: paciente.id, fecha: '2026-12-16', hora_inicio: '10:00', tipo: 'peluqueria' },
  })).status, 400);

  const filtradas = (await pedir('GET', '/citas?desde=2026-12-01&hasta=2026-12-31&tipo=vacunacion', { token: admin })).datos;
  afirmar('El filtro por tipo devuelve solo ese tipo',
    filtradas.every((c) => c.tipo === 'vacunacion'), `${filtradas.length} citas`);

  // ── Limpieza de lo que creó la auditoría ────────────────────
  // Sin esto los registros de prueba se acumulan una tanda por corrida y
  // acaban ensuciando el tablero de la demo.
  titulo('Limpieza');
  await pedir('DELETE', `/citas/${citaVac.datos.id}`, { token: admin });
  await pedir('DELETE', `/citas/${sinTipo.datos.id}`, { token: admin });
  await pedir('DELETE', `/pacientes/${nuevoPac.datos.id}`, { token: admin });

  // Internamientos, consultas y productos no tienen endpoint de borrado
  // (son historia clínica: la API no la deja eliminar, y está bien).
  // Se limpian por SQL, acotado a lo que esta auditoría marcó.
  const borrados = await limpiarPorSql();
  console.log(`  ${GRIS}eliminados: 2 citas, 1 paciente y ${borrados} registros marcados "AUDITORÍA"${RESET}`);
  console.log(`  ${GRIS}se conserva la clínica "${OTRA_EMAIL}" (sin datos) para no re-registrarla cada vez${RESET}`);

  // ── Resultado ───────────────────────────────────────────────
  const color = fallos === 0 ? VERDE : ROJO;
  console.log(`\n${color}═══════════════════════════════════════════════${RESET}`);
  console.log(`${color}  ${pruebas - fallos}/${pruebas} comprobaciones OK${fallos ? ` · ${fallos} FALLOS` : ' · sin fugas detectadas'}${RESET}`);
  console.log(`${color}═══════════════════════════════════════════════${RESET}`);
  process.exit(fallos === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`\n${ROJO}✗ ERROR: ${err.message}${RESET}`);
  console.error(err.stack);
  process.exit(1);
});
