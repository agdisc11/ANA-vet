#!/usr/bin/env node
/**
 * Aplica un archivo de migración SQL a la base de datos del .env.
 *
 *   Uso: node scripts/run-migration.js src/db/migrations/2026-07-20_create_cita.sql
 *
 * Las migraciones deben ser idempotentes (CREATE TABLE IF NOT EXISTS,
 * DROP TRIGGER IF EXISTS antes de CREATE, etc.).
 *
 * ── Por qué separa las sentencias en vez de mandar el archivo entero ──
 * Antes se enviaba todo de golpe con `multipleStatements: true`. Eso
 * funciona para DDL simple, pero se rompe en cuanto una migración define
 * un TRIGGER o un PROCEDURE: su cuerpo `BEGIN … END` contiene `;`, y el
 * parser de multi-sentencias corta ahí, dejando el trigger a medias.
 *
 * El cliente `mysql` de consola resuelve esto con la directiva DELIMITER,
 * que NO es SQL: la interpreta el propio cliente. Aquí se hace lo mismo —
 * este script es el cliente. Se separan las sentencias respetando
 * comillas, backticks y comentarios, y se ejecutan una por una, lo que
 * además permite señalar exactamente cuál falló.
 */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

/**
 * Separa un script SQL en sentencias.
 *
 * Recorre carácter a carácter porque un `;` solo termina una sentencia
 * si está "al aire": dentro de una cadena, de un identificador con
 * backticks o de un comentario es texto normal.
 *
 * Soporta `DELIMITER x` para los cuerpos de triggers y procedimientos.
 *
 * @param {string} sql
 * @returns {string[]} sentencias sin el delimitador final
 */
function separarSentencias(sql) {
  const sentencias = [];
  let delimitador = ';';
  let actual = '';
  let i = 0;

  const quedaPor = (texto) => sql.startsWith(texto, i);

  while (i < sql.length) {
    const c = sql[i];

    // ── DELIMITER: solo válido al principio de una línea ──
    if (/[\r\n]/.test(sql[i - 1] ?? '\n') && /^delimiter[ \t]/i.test(sql.slice(i, i + 11))) {
      const finLinea = sql.indexOf('\n', i);
      const linea = sql.slice(i, finLinea === -1 ? sql.length : finLinea);
      delimitador = linea.trim().split(/[ \t]+/)[1];
      i = finLinea === -1 ? sql.length : finLinea + 1;
      continue;
    }

    // ── Comentarios ──
    if (quedaPor('--') && /[ \t\r\n]/.test(sql[i + 2] ?? '\n')) {
      const fin = sql.indexOf('\n', i);
      i = fin === -1 ? sql.length : fin + 1;
      actual += '\n';
      continue;
    }
    if (c === '#') {
      const fin = sql.indexOf('\n', i);
      i = fin === -1 ? sql.length : fin + 1;
      actual += '\n';
      continue;
    }
    if (quedaPor('/*')) {
      const fin = sql.indexOf('*/', i + 2);
      i = fin === -1 ? sql.length : fin + 2;
      continue;
    }

    // ── Cadenas e identificadores: se copian tal cual ──
    if (c === "'" || c === '"' || c === '`') {
      const cierre = c;
      actual += c;
      i++;
      while (i < sql.length) {
        // Escape con barra (no aplica a backticks)
        if (sql[i] === '\\' && cierre !== '`') {
          actual += sql.slice(i, i + 2);
          i += 2;
          continue;
        }
        // Comilla duplicada = comilla literal ('' o `` )
        if (sql[i] === cierre && sql[i + 1] === cierre) {
          actual += cierre + cierre;
          i += 2;
          continue;
        }
        actual += sql[i];
        if (sql[i] === cierre) { i++; break; }
        i++;
      }
      continue;
    }

    // ── Fin de sentencia ──
    if (quedaPor(delimitador)) {
      const sentencia = actual.trim();
      if (sentencia) sentencias.push(sentencia);
      actual = '';
      i += delimitador.length;
      continue;
    }

    actual += c;
    i++;
  }

  const ultima = actual.trim();
  if (ultima) sentencias.push(ultima);
  return sentencias;
}

/** Primeras palabras de una sentencia, para reportar avance sin volcar el SQL entero. */
const resumir = (sentencia) =>
  sentencia.replace(/\s+/g, ' ').slice(0, 70) + (sentencia.length > 70 ? '…' : '');

async function main() {
  const archivo = process.argv[2];
  if (!archivo) {
    console.error('Uso: node scripts/run-migration.js <ruta-al-archivo.sql>');
    process.exit(1);
  }
  const ruta = path.resolve(process.cwd(), archivo);
  const sql = fs.readFileSync(ruta, 'utf8');
  const sentencias = separarSentencias(sql);

  const conexion = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    multipleStatements: true, // PREPARE/EXECUTE de las migraciones idempotentes
  });

  try {
    for (const [indice, sentencia] of sentencias.entries()) {
      try {
        await conexion.query(sentencia);
      } catch (err) {
        // Sin esto el error solo dice "syntax error" sin decir dónde
        console.error(`\n✖ Falló la sentencia ${indice + 1}/${sentencias.length}:`);
        console.error(`  ${resumir(sentencia)}`);
        throw err;
      }
    }
    console.log(`✔ Migración aplicada: ${path.basename(ruta)} (${sentencias.length} sentencias)`);
  } finally {
    await conexion.end();
  }
}

// Solo corre la migración si se invoca como programa. Sin este guard,
// importar el módulo para reutilizar separarSentencias (los tests lo
// hacen) aplicaría la migración como efecto secundario del require.
if (require.main === module) {
  main().catch((err) => {
    console.error('✖ Error en migración:', err.message);
    process.exit(1);
  });
}

module.exports = { separarSentencias };
