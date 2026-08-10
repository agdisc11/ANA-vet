const mysql = require('mysql2');
require('dotenv').config();
const { empleadoActual } = require('../auth/contextoPeticion');

/**
 * Pool de conexiones MySQL.
 *
 * Se exportan DOS interfaces sobre el MISMO pool:
 *   - `db`   → API de callbacks (legacy). La usan las rutas aún no migradas
 *              a la arquitectura en capas. NO usar en código nuevo.
 *   - `pool` → API de promesas (mysql2/promise). Úsala en código nuevo.
 *
 * Helpers:
 *   - `query(sql, params)`        → Promise<rows> (compatible con el helper anterior)
 *   - `withTransaction(trabajo)`  → ejecuta `trabajo({ query })` dentro de una
 *                                   transacción con commit/rollback/release automáticos.
 */
const db = mysql.createPool({
  host: process.env.DB_HOST,
  // Los MySQL gestionados (RDS, Railway, Aiven…) rara vez usan el 3306.
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

const pool = db.promise();

/** Sentencias que disparan los triggers de auditoría. */
const ES_ESCRITURA = /^\s*(?:\/\*.*?\*\/\s*)?(INSERT|UPDATE|DELETE|REPLACE)\b/i;

/**
 * Consulta suelta (fuera de transacción).
 *
 * Las LECTURAS van directas al pool, como siempre.
 *
 * Las ESCRITURAS toman una conexión dedicada para poder fijar
 * @app_empleado_id justo antes: los triggers de auditoría la leen para
 * saber quién hizo el cambio, y como es una variable por conexión, con
 * `pool.query` el SET y el INSERT podrían salir por conexiones distintas
 * y la identidad se perdería.
 *
 * Se fija SIEMPRE, incluso a NULL. Omitirlo cuando no hay sesión dejaría
 * el valor de la petición anterior en una conexión reciclada del pool, y
 * la bitácora atribuiría el cambio a quien no fue — un error de auditoría
 * peor que no tener autor.
 *
 * Cuesta un viaje extra por escritura. Es asumible: se escribe mucho
 * menos de lo que se lee, y a cambio la bitácora es fiable.
 */
async function query(sql, params) {
  if (!ES_ESCRITURA.test(sql)) {
    const [rows] = await pool.query(sql, params);
    return rows;
  }

  const conexion = await pool.getConnection();
  try {
    await conexion.query('SET @app_empleado_id = ?', [empleadoActual()]);
    const [rows] = await conexion.query(sql, params);
    return rows;
  } finally {
    conexion.release();
  }
}

/**
 * Ejecuta `trabajo` dentro de una transacción.
 * `trabajo` recibe { query } ligado a la conexión dedicada de la transacción.
 * Si `trabajo` lanza, se hace rollback y se re-lanza el error.
 *
 * @example
 * const reciboId = await withTransaction(async (tx) => {
 *   const r = await tx.query('INSERT INTO recibo ...', [...]);
 *   await tx.query('INSERT INTO recibo_item ...', [...]);
 *   return r.insertId;
 * });
 */
async function withTransaction(trabajo) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    // Identidad para los triggers de auditoría.
    //
    // Va DENTRO de la transacción y no en cualquier consulta suelta
    // porque @app_empleado_id es una variable POR CONEXIÓN: con un pool,
    // dos consultas seguidas pueden salir por conexiones distintas y la
    // variable no viajaría con ellas. Aquí la conexión está dedicada y
    // reservada hasta el commit, así que todo lo que escriba este
    // trabajo la verá.
    //
    // Se fija siempre, incluso a NULL: si no se limpiara, una conexión
    // reciclada del pool arrastraría el empleado de la petición anterior
    // y la bitácora atribuiría cambios a quien no fue.
    await conexion.query('SET @app_empleado_id = ?', [empleadoActual()]);

    const resultado = await trabajo({
      query: async (sql, params) => {
        const [rows] = await conexion.query(sql, params);
        return rows;
      },
    });
    await conexion.commit();
    return resultado;
  } catch (err) {
    await conexion.rollback();
    throw err;
  } finally {
    conexion.release();
  }
}

// Verificación de conectividad al arrancar (omitida en tests)
if (process.env.NODE_ENV !== 'test') {
  db.getConnection((err, connection) => {
    if (err) {
      console.error('Error conectando a MySQL:', err.message);
    } else {
      console.log('MySQL conectado');
      connection.release();
    }
  });
}

module.exports = { db, pool, query, withTransaction };
