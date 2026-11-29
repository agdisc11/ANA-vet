#!/usr/bin/env node
/**
 * Carga un respaldo hecho con scripts/respaldo.js en la base del .env.
 *
 *   node scripts/restaurar.js respaldos/vaivet_..._.sql.gz --si
 *
 * REEMPLAZA las tablas de la base (DROP TABLE + datos del respaldo).
 * Sin --si solo dice qué haría. Con Render: descarga el archivo del
 * bucket y córrelo desde la Shell del servicio vaivet-api.
 */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const zlib = require('zlib');
const mysql = require('mysql2/promise');

(async () => {
  const [archivo, confirmar] = process.argv.slice(2);
  if (!archivo) throw new Error('Uso: node scripts/restaurar.js <archivo.sql.gz> --si');
  const crudo = fs.readFileSync(archivo);
  const sql = archivo.endsWith('.gz') ? zlib.gunzipSync(crudo).toString('utf8') : crudo.toString('utf8');
  const tablas = (sql.match(/^CREATE TABLE/gm) || []).length;

  if (confirmar !== '--si') {
    console.log(`Se reemplazarían ${tablas} tablas de la base "${process.env.DB_NAME}" en ${process.env.DB_HOST}.`);
    console.log('Si es correcto, repite el comando agregando --si');
    return;
  }
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    multipleStatements: true,
  });
  try {
    await db.query(sql);
    console.log(`✔ Restaurado: ${tablas} tablas en "${process.env.DB_NAME}".`);
  } finally {
    await db.end();
  }
})().catch((e) => {
  console.error('✖', e.message);
  process.exit(1);
});
