#!/usr/bin/env node
/**
 * Banco de pruebas de consultas (evidencia para Bases de Datos Avanzadas).
 *
 *   node scripts/benchmark-consultas.js cargar    # genera volumen
 *   node scripts/benchmark-consultas.js medir     # EXPLAIN + tiempos
 *   node scripts/benchmark-consultas.js limpiar   # borra los datos de carga
 *
 * ── Por qué hace falta generar datos ────────────────────────
 * Con las decenas de filas de la demo, el optimizador elige recorrer la
 * tabla entera porque es lo más barato, y cualquier medición sale en 0 ms.
 * Un índice solo demuestra su valor cuando hay volumen: las conclusiones
 * sacadas de una tabla pequeña no se sostienen en producción.
 *
 * Los datos se cargan bajo una clínica propia ("CARGA — banco de
 * pruebas") para poder borrarlos después sin tocar la demo, y para medir
 * el aislamiento multi-tenant con datos de varias clínicas mezclados,
 * que es la situación real.
 */

require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');

const VERDE = '\x1b[32m', ROJO = '\x1b[31m', GRIS = '\x1b[90m', AMARILLO = '\x1b[33m', RESET = '\x1b[0m';

const NOMBRE_CLINICA = 'CARGA — banco de pruebas';
const TUTORES = 2_000;
const PACIENTES = 6_000;
const EPISODIOS = 20_000; // repartidos entre hospitalización y cirugía
const CITAS = 40_000;

const ESTADOS = ['programado', 'en_proceso', 'recuperacion', 'alta', 'cancelado'];
const TIPOS_CITA = ['consulta', 'vacunacion', 'revision', 'cirugia', 'hospitalizacion', 'estetica'];
const ESTADOS_CITA = ['programada', 'confirmada', 'en_sala', 'atendida', 'cancelada', 'no_asistio'];
const ESPECIES = ['Perro', 'Gato', 'Conejo', 'Ave', 'Reptil'];

// Generador con semilla: la carga es reproducible entre corridas
let semilla = 20260809;
const aleatorio = () => {
  semilla = (semilla * 1103515245 + 12345) & 0x7fffffff;
  return semilla / 0x7fffffff;
};
const elegir = (lista) => lista[Math.floor(aleatorio() * lista.length)];
const entero = (min, max) => min + Math.floor(aleatorio() * (max - min + 1));
const fechaISO = (diasAtras) => {
  const d = new Date(Date.now() - diasAtras * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function conectar() {
  return mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    multipleStatements: false,
  });
}

async function idClinicaCarga(c, crear = false) {
  const [filas] = await c.query('SELECT id FROM clinicas WHERE nombre = ?', [NOMBRE_CLINICA]);
  if (filas[0]) return filas[0].id;
  if (!crear) return null;
  const [r] = await c.query(
    'INSERT INTO clinicas (nombre, email, password_hash) VALUES (?,?,?)',
    [NOMBRE_CLINICA, `carga-${Date.now()}@anavet.local`, 'sin-acceso']
  );
  return r.insertId;
}

/** Inserta en lotes: 20 000 INSERT sueltos son 20 000 viajes de red. */
async function porLotes(c, sql, filas, tam = 500) {
  for (let i = 0; i < filas.length; i += tam) {
    const lote = filas.slice(i, i + tam);
    const marcadores = lote.map(() => `(${lote[0].map(() => '?').join(',')})`).join(',');
    await c.query(sql + ' VALUES ' + marcadores, lote.flat());
  }
}

async function cargar() {
  const c = await conectar();
  console.log(`${AMARILLO}━━ Generando volumen${RESET}`);

  if (await idClinicaCarga(c)) {
    console.log(`${ROJO}Ya hay datos de carga. Corre "limpiar" antes.${RESET}`);
    await c.end();
    process.exit(1);
  }
  const clinicaId = await idClinicaCarga(c, true);
  console.log(`  clínica de carga: ${clinicaId}`);

  // La auditoría no debe registrar la carga: son datos sintéticos
  await c.query('SET @app_empleado_id = NULL');

  await porLotes(c, 'INSERT INTO tutor (clinica_id, nombre, apellidos, telefono, correo)',
    Array.from({ length: TUTORES }, (_, i) =>
      [clinicaId, `TutorCarga${i}`, `Apellido${i % 300}`, `55${String(10000000 + i).slice(0, 8)}`, `carga${i}@ejemplo.mx`]));
  const [tutores] = await c.query('SELECT id FROM tutor WHERE clinica_id = ?', [clinicaId]);
  console.log(`  tutores:     ${tutores.length}`);

  await porLotes(c, 'INSERT INTO paciente (clinica_id, tutor_id, nombre, especie, sexo, fecha_nacimiento)',
    Array.from({ length: PACIENTES }, (_, i) =>
      [clinicaId, elegir(tutores).id, `PacienteCarga${i}`, elegir(ESPECIES),
       aleatorio() > 0.5 ? 'Macho' : 'Hembra', fechaISO(entero(60, 4000))]));
  const [pacientes] = await c.query('SELECT id FROM paciente WHERE clinica_id = ?', [clinicaId]);
  console.log(`  pacientes:   ${pacientes.length}`);

  await porLotes(c, 'INSERT INTO expediente (clinica_id, paciente_id, fecha_apertura)',
    pacientes.map((p) => [clinicaId, p.id, fechaISO(entero(1, 900))]));
  const [expedientes] = await c.query('SELECT id FROM expediente WHERE clinica_id = ?', [clinicaId]);
  console.log(`  expedientes: ${expedientes.length}`);

  const mitad = Math.floor(EPISODIOS / 2);
  await porLotes(c, 'INSERT INTO hospitalizacion (expediente_id, fecha_ingreso, estado, historia_clinica)',
    Array.from({ length: mitad }, () =>
      [elegir(expedientes).id, fechaISO(entero(1, 900)), elegir(ESTADOS), 'Carga sintética']));
  await porLotes(c, 'INSERT INTO cirugia (expediente_id, fecha, estado, procedimiento)',
    Array.from({ length: mitad }, () =>
      [elegir(expedientes).id, fechaISO(entero(1, 900)), elegir(ESTADOS), 'Procedimiento de carga']));
  console.log(`  episodios:   ${mitad * 2}`);

  await porLotes(c, 'INSERT INTO cita (clinica_id, paciente_id, fecha, hora_inicio, duracion_min, tipo, estado, motivo)',
    Array.from({ length: CITAS }, () =>
      [clinicaId, elegir(pacientes).id, fechaISO(entero(-120, 700)),
       `${String(entero(8, 19)).padStart(2, '0')}:${elegir(['00', '30'])}:00`,
       elegir([15, 20, 30, 45, 60]), elegir(TIPOS_CITA), elegir(ESTADOS_CITA), 'Carga sintética']));
  console.log(`  citas:       ${CITAS}`);

  // La carga disparó los triggers: se limpia su rastro sintético
  const [ctrl] = await c.query('DELETE FROM control WHERE empleado_id IS NULL AND fecha >= NOW() - INTERVAL 1 HOUR');
  console.log(`  ${GRIS}bitácora de la carga descartada: ${ctrl.affectedRows} filas${RESET}`);

  // Sin estadísticas frescas el optimizador decide con datos viejos
  for (const t of ['tutor', 'paciente', 'expediente', 'hospitalizacion', 'cirugia', 'cita']) {
    await c.query(`ANALYZE TABLE ${t}`);
  }
  console.log(`  ${GRIS}ANALYZE TABLE ejecutado${RESET}`);
  await c.end();
}

// ── Consultas bajo medición ─────────────────────────────────
//
// Las dos primeras van EMPAREJADAS a propósito: la variante con vista y
// la que realmente ejecuta el repositorio. La comparación es la evidencia
// de por qué el camino caliente no usa la vista, y se vuelve a medir cada
// vez para que la afirmación no envejezca.
const CONSULTAS = (clinicaId) => [
  {
    nombre: 'Conteo por estado · CON VISTA',
    sql: 'SELECT estado, COUNT(*) AS total FROM v_internamiento WHERE clinica_id = ? GROUP BY estado',
    params: [clinicaId],
  },
  {
    nombre: 'Conteo por estado · PRODUCCIÓN (UNION empujado)',
    sql: `SELECT estado, SUM(subtotal) AS total FROM (
            SELECT h.estado AS estado, COUNT(*) AS subtotal
              FROM hospitalizacion h JOIN expediente e ON h.expediente_id = e.id
             WHERE e.clinica_id = ? GROUP BY h.estado
            UNION ALL
            SELECT c.estado, COUNT(*)
              FROM cirugia c JOIN expediente e ON c.expediente_id = e.id
             WHERE e.clinica_id = ? GROUP BY c.estado
          ) AS conteos GROUP BY estado`,
    params: [clinicaId, clinicaId],
  },
  {
    nombre: 'Tablero filtrado · CON VISTA',
    sql: `SELECT i.* FROM v_internamiento i
           WHERE i.clinica_id = ? AND i.estado = 'en_proceso'
           ORDER BY i.fecha_inicio DESC LIMIT 50`,
    params: [clinicaId],
  },
  {
    nombre: 'Tablero filtrado · PRODUCCIÓN (UNION empujado)',
    sql: `SELECT * FROM (
            SELECT 'hospitalizacion' AS tipo, h.id, h.estado, h.fecha_ingreso AS fecha_inicio
              FROM hospitalizacion h JOIN expediente e ON h.expediente_id = e.id
             WHERE e.clinica_id = ? AND h.estado = 'en_proceso'
            UNION ALL
            SELECT 'cirugia', c.id, c.estado, c.fecha
              FROM cirugia c JOIN expediente e ON c.expediente_id = e.id
             WHERE e.clinica_id = ? AND c.estado = 'en_proceso'
          ) AS x ORDER BY fecha_inicio DESC LIMIT 50`,
    params: [clinicaId, clinicaId],
  },
  {
    nombre: 'Agenda de una semana',
    sql: `SELECT * FROM v_agenda WHERE clinica_id = ? AND fecha BETWEEN ? AND ? ORDER BY fecha, hora_inicio`,
    params: [clinicaId, fechaISO(7), fechaISO(0)],
  },
  {
    nombre: 'Búsqueda global de pacientes',
    sql: `SELECT id, nombre FROM paciente WHERE clinica_id = ? AND nombre LIKE ? LIMIT 20`,
    params: [clinicaId, 'PacienteCarga1%'],
  },
];

async function medir() {
  const c = await conectar();
  const clinicaId = await idClinicaCarga(c);
  if (!clinicaId) {
    console.log(`${ROJO}No hay datos de carga. Corre "cargar" primero.${RESET}`);
    await c.end();
    process.exit(1);
  }

  const [[vol]] = await c.query(
    `SELECT (SELECT COUNT(*) FROM v_internamiento) episodios,
            (SELECT COUNT(*) FROM cita) citas,
            (SELECT COUNT(*) FROM paciente) pacientes`
  );
  console.log(`${AMARILLO}━━ Volumen actual${RESET}`);
  console.log(`  ${vol.episodios} episodios · ${vol.citas} citas · ${vol.pacientes} pacientes\n`);

  for (const q of CONSULTAS(clinicaId)) {
    console.log(`${AMARILLO}━━ ${q.nombre}${RESET}`);

    const [plan] = await c.query('EXPLAIN FORMAT=JSON ' + q.sql, q.params);
    const j = JSON.parse(plan[0].EXPLAIN);
    const texto = JSON.stringify(j);
    const costo = (texto.match(/"query_cost":\s*"([\d.]+)"/) || [])[1];
    const escaneos = [...texto.matchAll(/"rows_examined_per_scan":\s*(\d+)/g)].map((m) => Number(m[1]));
    const accesos = [...texto.matchAll(/"access_type":\s*"(\w+)"/g)].map((m) => m[1]);
    const claves = [...texto.matchAll(/"key":\s*"([^"]+)"/g)].map((m) => m[1]);

    // Tres corridas: la primera calienta la caché de InnoDB
    const tiempos = [];
    for (let i = 0; i < 3; i++) {
      const t0 = process.hrtime.bigint();
      await c.query(q.sql, q.params);
      tiempos.push(Number(process.hrtime.bigint() - t0) / 1e6);
    }

    const escaneoCompleto = accesos.includes('ALL');
    console.log(`  costo estimado:      ${costo ?? '?'}`);
    console.log(`  filas por escaneo:   ${escaneos.length ? Math.max(...escaneos) : '?'} (máx)`);
    console.log(`  tipos de acceso:     ${[...new Set(accesos)].join(', ') || '—'} ${escaneoCompleto ? ROJO + '← escaneo completo' + RESET : VERDE + '✓' + RESET}`);
    console.log(`  índices usados:      ${[...new Set(claves)].join(', ') || ROJO + 'ninguno' + RESET}`);
    console.log(`  tiempo:              ${tiempos.map((t) => t.toFixed(1) + ' ms').join(' · ')}\n`);
  }
  await c.end();
}

async function limpiar() {
  const c = await conectar();
  const clinicaId = await idClinicaCarga(c);
  if (!clinicaId) {
    console.log('No hay datos de carga que borrar.');
    await c.end();
    return;
  }
  console.log(`${AMARILLO}━━ Borrando la carga (clínica ${clinicaId})${RESET}`);
  // El borrado va en cascada por las FK; se hace en orden para no
  // depender del orden en que MySQL las resuelva
  await c.query('SET @app_empleado_id = NULL');
  await c.query('DELETE FROM cita WHERE clinica_id = ?', [clinicaId]);
  await c.query(
    'DELETE h FROM hospitalizacion h JOIN expediente e ON h.expediente_id = e.id WHERE e.clinica_id = ?', [clinicaId]);
  await c.query(
    'DELETE cx FROM cirugia cx JOIN expediente e ON cx.expediente_id = e.id WHERE e.clinica_id = ?', [clinicaId]);
  await c.query('DELETE FROM expediente WHERE clinica_id = ?', [clinicaId]);
  await c.query('DELETE FROM paciente WHERE clinica_id = ?', [clinicaId]);
  await c.query('DELETE FROM tutor WHERE clinica_id = ?', [clinicaId]);
  await c.query('DELETE FROM clinicas WHERE id = ?', [clinicaId]);
  const [ctrl] = await c.query('DELETE FROM control WHERE empleado_id IS NULL AND fecha >= NOW() - INTERVAL 2 HOUR');
  console.log(`  ${GRIS}bitácora del borrado descartada: ${ctrl.affectedRows} filas${RESET}`);
  console.log(`${VERDE}  listo${RESET}`);
  await c.end();
}

const accion = process.argv[2];
const acciones = { cargar, medir, limpiar };
if (!acciones[accion]) {
  console.log('Uso: node scripts/benchmark-consultas.js cargar|medir|limpiar');
  process.exit(1);
}
acciones[accion]().catch((err) => {
  console.error(`${ROJO}✗ ${err.message}${RESET}`);
  process.exit(1);
});
