/**
 * Enlaces de recuperación de contraseña. Único lugar con SQL de la
 * tabla `recuperacion_password`. Solo maneja hashes de tokens.
 */
class RecuperacionRepository {
  #query;

  constructor({ query }) {
    this.#query = query;
  }

  async crear({ tipo, usuarioId, clinicaId, tokenHash, expiraEn }) {
    await this.#query(
      `INSERT INTO recuperacion_password (tipo, usuario_id, clinica_id, token_hash, expira_en)
       VALUES (?, ?, ?, ?, ?)`,
      [tipo, usuarioId, clinicaId, tokenHash, expiraEn]
    );
  }

  /** Anula los enlaces pendientes de un usuario (al pedir uno nuevo o al usarlo). */
  async invalidarPendientes(tipo, usuarioId, ahora) {
    await this.#query(
      'UPDATE recuperacion_password SET usado_en = ? WHERE tipo = ? AND usuario_id = ? AND usado_en IS NULL',
      [ahora, tipo, usuarioId]
    );
  }

  /** Enlace aún utilizable (sin usar y sin caducar), o null. */
  async buscarVigente(tokenHash, ahora) {
    const rows = await this.#query(
      `SELECT id, tipo, usuario_id, clinica_id, expira_en
       FROM recuperacion_password
       WHERE token_hash = ? AND usado_en IS NULL AND expira_en > ?
       LIMIT 1`,
      [tokenHash, ahora]
    );
    return rows[0] ?? null;
  }
}

module.exports = RecuperacionRepository;
