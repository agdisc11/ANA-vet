/**
 * Opciones de conexión a MySQL compartidas por la app y los scripts.
 * Único lugar donde se decide CÓMO se conecta.
 *
 * TLS (por defecto): la conexión va cifrada. Además de proteger los
 * datos de pacientes en tránsito, es lo que permite que mysql2 ≥ 3.15
 * se autentique con `caching_sha2_password` (el método por defecto de
 * MySQL 8): sin TLS se negaría a pedir la llave pública del servidor.
 * MySQL 8.4 genera sus certificados solo y son autofirmados, por eso
 * no se valida la cadena (`rejectUnauthorized: false`): el canal va
 * cifrado dentro de la red privada de Render.
 *
 * DB_SSL=off desactiva TLS (solo para un MySQL sin TLS) y vuelve al
 * método anterior, que pide la llave pública sin cifrar.
 */
function opcionesConexion(extra = {}) {
  const sinTls = String(process.env.DB_SSL || '').toLowerCase() === 'off';
  return {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    ...(sinTls ? { allowPublicKeyRetrieval: true } : { ssl: { rejectUnauthorized: false } }),
    ...extra,
  };
}

module.exports = { opcionesConexion };
