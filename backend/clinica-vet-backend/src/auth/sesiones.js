/**
 * ¿Sigue valiendo una sesión? (se consulta en cada petición autenticada)
 *
 * El token JWT dura 8 h y por sí solo no se puede "retirar". Este
 * verificador lo complementa con el estado real en la base:
 *   - la cuenta sigue existiendo y activa (empleado dado de baja, clínica
 *     suspendida → fuera);
 *   - el token se emitió después de `sesion_valida_desde` (cambio o
 *     recuperación de contraseña, baja o cambio de rol → fuera).
 *
 * Caché de 15 s por usuario: una clínica hace muchas peticiones seguidas
 * y no hace falta ir a la base en cada una. Peor caso: una sesión
 * revocada sigue 15 s más.
 */
const TTL_MS = 15_000;

/** Fecha truncada al segundo (los JWT llevan `iat` en segundos). */
const alSegundo = (fecha = new Date()) => new Date(Math.floor(fecha.getTime() / 1000) * 1000);

function crearVerificadorSesion({ query, ttlMs = TTL_MS, reloj = () => Date.now() }) {
  const cache = new Map();

  async function estado(tipo, id) {
    if (tipo === 'clinica') {
      const rows = await query('SELECT activa AS activa, sesion_valida_desde FROM clinicas WHERE id = ?', [id]);
      return rows[0] ? { activa: Boolean(rows[0].activa), desde: rows[0].sesion_valida_desde } : null;
    }
    const rows = await query(
      `SELECT e.activo AND c.activa AS activa, e.sesion_valida_desde
       FROM empleados e JOIN clinicas c ON c.id = e.clinica_id
       WHERE e.id = ?`,
      [id]
    );
    return rows[0] ? { activa: Boolean(rows[0].activa), desde: rows[0].sesion_valida_desde } : null;
  }

  /**
   * @param {{ tipo: 'clinica'|'empleado', id: number, iat: number }} usuario payload del JWT
   * @returns {Promise<boolean>}
   */
  async function verificar(usuario) {
    const clave = `${usuario.tipo}:${usuario.id}`;
    const ahora = reloj();
    let e = cache.get(clave);
    // Se vuelve a leer si caducó o si el token es MÁS NUEVO que lo leído:
    // un inicio de sesión reciente (p. ej. tras reactivar al empleado)
    // no debe chocar con un estado viejo guardado.
    if (!e || e.hasta < ahora || Number(usuario.iat) * 1000 > e.leidoEn) {
      e = { valor: await estado(usuario.tipo, usuario.id), hasta: ahora + ttlMs, leidoEn: ahora };
      cache.set(clave, e);
      if (cache.size > 5000) cache.delete(cache.keys().next().value);
    }
    const s = e.valor;
    if (!s || !s.activa) return false;
    if (s.desde && Number(usuario.iat) < Math.floor(new Date(s.desde).getTime() / 1000)) return false;
    return true;
  }

  /** Olvida lo guardado de un usuario (tras revocarle la sesión). */
  verificar.olvidar = (tipo, id) => cache.delete(`${tipo}:${id}`);
  return verificar;
}

module.exports = { crearVerificadorSesion, alSegundo, TTL_MS };
