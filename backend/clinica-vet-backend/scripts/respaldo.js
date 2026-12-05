#!/usr/bin/env node
/**
 * Respaldo completo de la base de Vai-Vet en un .sql.gz.
 *
 *   node scripts/respaldo.js            → sube al bucket (si está configurado)
 *                                          o lo deja en ./respaldos/
 *   node scripts/restaurar.js archivo   → lo carga de vuelta
 *
 * En Render lo corre a diario un Cron Job (render.yaml). Va en Node y no
 * con mysqldump porque el entorno de Node de Render no trae el cliente
 * de MySQL. El resultado es SQL plano: también se puede cargar con
 *   gunzip -c archivo.sql.gz | mysql -u USUARIO -p BASE
 *
 * Bucket compatible con S3 (Cloudflare R2 tiene 10 GB gratis):
 *   RESPALDO_S3_ENDPOINT   https://<cuenta>.r2.cloudflarestorage.com
 *   RESPALDO_S3_BUCKET     vaivet-respaldos
 *   RESPALDO_S3_KEY_ID / RESPALDO_S3_SECRET
 *   RESPALDO_S3_REGION     auto (R2) o la región de AWS
 * Para borrar los viejos, configura en el bucket una regla de ciclo de
 * vida (p. ej. "eliminar objetos con más de 30 días").
 */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const mysql = require('mysql2/promise');
const { opcionesConexion } = require('../src/db/opciones');
const { subir } = require('../src/infra/s3');

const FILAS_POR_INSERT = 500;

async function volcar(db) {
  const partes = [];
  const salida = (t) => partes.push(t);
  const [[{ base }]] = await db.query('SELECT DATABASE() AS base');
  salida(`-- Respaldo de Vai-Vet: base ${base}, ${new Date().toISOString()}\n`);
  salida('SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\nSET UNIQUE_CHECKS = 0;\n\n');

  const [tablas] = await db.query(
    "SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name"
  );
  let totalFilas = 0;
  for (const { t } of tablas) {
    const [[crear]] = await db.query(`SHOW CREATE TABLE \`${t}\``);
    salida(`-- ── ${t}\nDROP TABLE IF EXISTS \`${t}\`;\n${crear['Create Table']};\n`);
    const [filas] = await db.query(`SELECT * FROM \`${t}\``);
    for (let i = 0; i < filas.length; i += FILAS_POR_INSERT) {
      const lote = filas.slice(i, i + FILAS_POR_INSERT)
        .map((f) => `(${Object.values(f).map((v) => db.escape(v)).join(',')})`);
      salida(`INSERT INTO \`${t}\` VALUES\n${lote.join(',\n')};\n`);
    }
    totalFilas += filas.length;
    salida('\n');
  }
  salida('SET FOREIGN_KEY_CHECKS = 1;\nSET UNIQUE_CHECKS = 1;\n');
  return { sql: partes.join(''), tablas: tablas.length, filas: totalFilas, base };
}

(async () => {
  const db = await mysql.createConnection(opcionesConexion({
    // Fechas tal cual están guardadas (sin pasar por la zona horaria de Node)
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    typeCast: (campo, siguiente) => (campo.type === 'JSON' ? campo.string() : siguiente()),
  }));
  let resultado;
  try {
    // Lectura consistente aunque la clínica esté trabajando
    await db.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await db.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    resultado = await volcar(db);
    await db.query('COMMIT');
  } finally {
    await db.end();
  }

  const gz = zlib.gzipSync(resultado.sql, { level: 9 });
  const sello = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const nombre = `vaivet_${resultado.base}_${sello}.sql.gz`;
  const resumen = `${resultado.tablas} tablas, ${resultado.filas} filas, ${(gz.length / 1024).toFixed(0)} KB`;

  if (process.env.RESPALDO_S3_BUCKET) {
    // Con bucket pero sin llaves, R2 solo respondería "Unauthorized": se
    // dice qué variable falta para que el aviso de Render sea claro.
    const faltan = ['RESPALDO_S3_ENDPOINT', 'RESPALDO_S3_KEY_ID', 'RESPALDO_S3_SECRET'].filter((v) => !process.env[v]);
    if (faltan.length) {
      throw new Error(`Falta configurar en Render (servicio vaivet-respaldo): ${faltan.join(', ')}. El respaldo se generó (${resumen}) pero no se pudo subir.`);
    }
    const url = await subir({
      endpoint: process.env.RESPALDO_S3_ENDPOINT,
      bucket: process.env.RESPALDO_S3_BUCKET,
      llave: nombre,
      cuerpo: gz,
      tipo: 'application/gzip',
      region: process.env.RESPALDO_S3_REGION || 'auto',
      llaveId: process.env.RESPALDO_S3_KEY_ID,
      secreto: process.env.RESPALDO_S3_SECRET,
    });
    console.log(`✔ Respaldo subido: ${url} (${resumen})`);
  } else {
    const dir = path.resolve(process.env.RESPALDO_DIR || 'respaldos');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, nombre), gz);
    console.log(`✔ Respaldo en ${path.join(dir, nombre)} (${resumen})`);
    console.log('  Sin RESPALDO_S3_BUCKET se queda en este disco: configúralo en producción.');
  }
})().catch((e) => {
  console.error('✖ Falló el respaldo:', e.message);
  process.exit(1);
});
