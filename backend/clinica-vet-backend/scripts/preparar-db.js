#!/usr/bin/env node
/**
 * Deja la base lista para la versión que se está desplegando.
 * Render lo corre antes de cada despliegue (preDeployCommand); también
 * sirve a mano:  node scripts/preparar-db.js
 *
 *   1. src/db/schema.sql          (CREATE TABLE IF NOT EXISTS)
 *   2. src/db/seed-catalogos.sql  (INSERT IGNORE: medicamentos, toxinas…)
 *   3. src/db/migrations/*.sql    las que falten, en orden de nombre, UNA
 *      vez cada una: quedan anotadas en la tabla `schema_migraciones`.
 *
 * Las migraciones que ya venían dentro de schema.sql (EN_SCHEMA) se
 * anotan como aplicadas sin correrlas: varias de las viejas no son
 * idempotentes y fallarían sobre una base que ya tiene esas columnas.
 * Las migraciones NUEVAS se escriben idempotentes (ver la de suscripción)
 * porque al regenerar schema.sql también quedan dentro.
 *
 * Correrlo en cada despliegue es seguro: en una base nueva crea todo y en
 * una existente solo aplica lo que falte.
 * Si la base aún no acepta conexiones (MySQL arrancando) reintenta un
 * rato antes de rendirse.
 */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { opcionesConexion } = require('../src/db/opciones');

const DB = path.join(__dirname, '..', 'src', 'db');

/** Migraciones ya incluidas en schema.sql (regenerado el 2026-11-29). */
const EN_SCHEMA = new Set([
  '2026-07-20_create_cita.sql',
  '2026-07-21_add_carnet_token_to_paciente.sql',
  '2026-07-21_add_producto_id_to_recibo_item.sql',
  '2026-07-21_create_recordatorio_enviado.sql',
  '2026-07-21_create_tratamiento_tarea.sql',
  '2026-08-09_internamiento_estados_y_tipo_cita.sql',
  '2026-11-29_create_estetica.sql',
  '2026-11-29_suscripcion_clinica.sql',
  'add_producto_id_to_solicitud_reabastecimiento.sql',
]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function conectar(intentos = 40) {
  for (let i = 1; ; i++) {
    try {
      return await mysql.createConnection(opcionesConexion({ multipleStatements: true }));
    } catch (e) {
      // Reintentar solo si MySQL aún no acepta conexiones; un error de
      // credenciales o de TLS no se arregla esperando.
      const transitorio = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'ECONNRESET', 'PROTOCOL_CONNECTION_LOST'].includes(e.code);
      if (!transitorio || i >= intentos) throw e;
      console.log(`  la base aún no responde (${e.code || e.message}), reintento ${i}/${intentos}…`);
      await sleep(3000);
    }
  }
}

(async () => {
  const db = await conectar();
  try {
    for (const archivo of ['schema.sql', 'seed-catalogos.sql']) {
      await db.query(fs.readFileSync(path.join(DB, archivo), 'utf8'));
      console.log(`✔ ${archivo}`);
    }

    await db.query(`CREATE TABLE IF NOT EXISTS schema_migraciones (
      nombre VARCHAR(200) PRIMARY KEY,
      aplicada_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`);
    const [hechas] = await db.query('SELECT nombre FROM schema_migraciones');
    const aplicadas = new Set(hechas.map((h) => h.nombre));

    const archivos = fs.readdirSync(path.join(DB, 'migrations')).filter((f) => f.endsWith('.sql')).sort();
    let nuevas = 0;
    for (const nombre of archivos) {
      if (aplicadas.has(nombre)) continue;
      if (!EN_SCHEMA.has(nombre)) {
        await db.query(fs.readFileSync(path.join(DB, 'migrations', nombre), 'utf8'));
        console.log(`✔ migración ${nombre}`);
        nuevas++;
      }
      await db.query('INSERT INTO schema_migraciones (nombre) VALUES (?)', [nombre]);
    }
    if (nuevas === 0) console.log('✔ migraciones al día');

    const [[{ n }]] = await db.query(
      'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()'
    );
    console.log(`Base lista: ${n} tablas.`);
  } finally {
    await db.end();
  }
})().catch((e) => {
  console.error('✖ No se pudo preparar la base:', e.message);
  process.exit(1);
});
