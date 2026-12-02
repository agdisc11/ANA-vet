const crypto = require('node:crypto');
const { ValidationError } = require('../errors/ApiError');
const { alSegundo } = require('../auth/sesiones');

/**
 * "Olvidé mi contraseña" para la cuenta de la clínica y para empleados.
 *
 * Reglas que garantiza:
 *   - La respuesta a "envíame el enlace" es SIEMPRE la misma, exista o
 *     no el correo: así no sirve para averiguar quién usa Vai-Vet.
 *   - El enlace lleva un token aleatorio de 256 bits; en la base solo se
 *     guarda su SHA-256. Caduca a los 30 minutos y sirve una sola vez.
 *   - Pedir un enlace nuevo anula los anteriores del mismo usuario.
 *   - Cuentas desactivadas o clínicas suspendidas no reciben enlace.
 */
const MINUTOS_VIGENCIA = 30;
const { MIN_PASSWORD } = require('../validators/tipos');

const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const tokenAleatorio = () => crypto.randomBytes(32).toString('base64url');

function escaparHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function armarCorreo({ nombre, cuenta, enlace }) {
  const texto = [
    `Hola ${nombre}:`,
    '',
    `Alguien (ojalá tú) pidió restablecer la contraseña de ${cuenta} en Vai-Vet.`,
    `Para elegir una nueva, abre este enlace en los próximos ${MINUTOS_VIGENCIA} minutos:`,
    '',
    enlace,
    '',
    'Si no lo pediste, ignora este correo: tu contraseña sigue igual.',
  ].join('\n');

  const html = `<!DOCTYPE html><html lang="es"><body style="margin:0;background:#f7f7f5;font-family:'Segoe UI',system-ui,sans-serif;color:#1f1e1c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border:1px solid #e7e5e2;border-radius:12px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font-weight:700;font-size:18px">Vai-Vet</p>
<p style="margin:0 0 12px;font-size:16px">Hola ${escaparHtml(nombre)}:</p>
<p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#4a4643">Pediste restablecer la contraseña de ${escaparHtml(cuenta)}. Elige una nueva con este botón; el enlace funciona durante ${MINUTOS_VIGENCIA} minutos y una sola vez.</p>
<p style="margin:0 0 24px"><a href="${escaparHtml(enlace)}" style="display:inline-block;background:#714B37;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">Elegir contraseña nueva</a></p>
<p style="margin:0 0 8px;font-size:13px;color:#6b6460">¿El botón no abre? Copia este enlace en el navegador:</p>
<p style="margin:0 0 24px;font-size:13px;word-break:break-all;color:#6b6460">${escaparHtml(enlace)}</p>
<p style="margin:0;font-size:13px;color:#6b6460">Si no lo pediste, ignora este correo: tu contraseña sigue igual.</p>
</td></tr></table></td></tr></table></body></html>`;

  return { asunto: 'Elige tu nueva contraseña de Vai-Vet', html, texto };
}

class RecuperacionService {
  #clinicas;
  #empleados;
  #recuperaciones;
  #passwords;
  #correo;
  #reloj;
  #generarToken;
  #log;

  constructor({
    clinicaRepository, empleadoRepository, recuperacionRepository, passwords, correo,
    reloj = () => new Date(), generarToken = tokenAleatorio, log = console,
  }) {
    this.#clinicas = clinicaRepository;
    this.#empleados = empleadoRepository;
    this.#recuperaciones = recuperacionRepository;
    this.#passwords = passwords;
    this.#correo = correo;
    this.#reloj = reloj;
    this.#generarToken = generarToken;
    this.#log = log;
  }

  /**
   * Envía el enlace a la cuenta de clínica y/o de empleado con ese correo.
   * Nunca revela si el correo existe.
   */
  async solicitar(email, { urlApp }) {
    const correo = String(email || '').trim().toLowerCase();
    const destinos = [];

    const clinica = await this.#clinicas.buscarPorEmail(correo);
    if (clinica && clinica.activa) {
      destinos.push({ tipo: 'clinica', usuarioId: clinica.id, clinicaId: clinica.id, nombre: clinica.nombre, cuenta: `la clínica ${clinica.nombre}` });
    }
    const empleado = await this.#empleados.buscarPorEmailConRelaciones(correo);
    if (empleado && empleado.activo && empleado.clinica_activa) {
      destinos.push({
        tipo: 'empleado', usuarioId: empleado.id, clinicaId: empleado.clinica_id,
        nombre: empleado.nombre, cuenta: `tu usuario en ${empleado.clinica_nombre}`,
      });
    }

    for (const d of destinos) {
      try {
        const ahora = this.#reloj();
        const token = this.#generarToken();
        await this.#recuperaciones.invalidarPendientes(d.tipo, d.usuarioId, ahora);
        await this.#recuperaciones.crear({
          tipo: d.tipo, usuarioId: d.usuarioId, clinicaId: d.clinicaId,
          tokenHash: sha256(token),
          expiraEn: new Date(ahora.getTime() + MINUTOS_VIGENCIA * 60_000),
        });
        const enlace = `${urlApp}/restablecer?token=${encodeURIComponent(token)}`;
        await this.#correo.enviar({ para: correo, ...armarCorreo({ nombre: d.nombre, cuenta: d.cuenta, enlace }) });
      } catch (e) {
        // Se registra pero no se le dice al usuario (misma respuesta siempre)
        this.#log.error(`[recuperacion] no se pudo enviar a ${d.tipo} #${d.usuarioId}: ${e.message}`);
      }
    }
  }

  /** ¿El enlace sigue sirviendo? (la pantalla avisa antes de pedir la contraseña) */
  async verificar(token) {
    if (!token) return { valido: false };
    const fila = await this.#recuperaciones.buscarVigente(sha256(String(token)), this.#reloj());
    return { valido: Boolean(fila) };
  }

  /** Cambia la contraseña con un enlace vigente y lo consume. */
  async restablecer(token, passwordNueva) {
    if (!passwordNueva || String(passwordNueva).length < MIN_PASSWORD) {
      throw new ValidationError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
    }
    const ahora = this.#reloj();
    const fila = token ? await this.#recuperaciones.buscarVigente(sha256(String(token)), ahora) : null;
    if (!fila) {
      throw new ValidationError('El enlace ya no es válido: caducó o ya se usó. Pide uno nuevo.');
    }
    const hash = await this.#passwords.hashPassword(String(passwordNueva));
    // Además de la contraseña, cierra cualquier sesión abierta con la
    // anterior (por si alguien más la conocía)
    const desde = alSegundo(ahora);
    if (fila.tipo === 'clinica') {
      await this.#clinicas.actualizarPassword(fila.usuario_id, hash, desde);
    } else {
      await this.#empleados.updateById(fila.usuario_id, fila.clinica_id, { password_hash: hash, sesion_valida_desde: desde });
    }
    await this.#recuperaciones.invalidarPendientes(fila.tipo, fila.usuario_id, ahora);
    return { tipo: fila.tipo };
  }
}

RecuperacionService.MINUTOS_VIGENCIA = MINUTOS_VIGENCIA;
RecuperacionService.sha256 = sha256;

module.exports = RecuperacionService;
