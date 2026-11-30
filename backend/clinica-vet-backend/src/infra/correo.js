/**
 * Envío de correos transaccionales (recuperar contraseña).
 *
 * Con BREVO_API_KEY usa la API HTTP de Brevo (300 correos al día en el
 * plan gratis; no hace falta SDK). El remitente (CORREO_REMITENTE) debe
 * estar verificado en Brevo → Senders.
 *
 * Sin llave:
 *   - en desarrollo escribe el correo en la consola (para probar el flujo);
 *   - en producción NO escribe el contenido (llevaría el enlace secreto
 *     a los logs): solo avisa que el correo no está configurado.
 */
const API_BREVO = 'https://api.brevo.com/v3/smtp/email';

function crearCorreo({ apiKey, remitente, remitenteNombre = 'Vai-Vet', produccion = false, fetchImpl = fetch, log = console }) {
  const configurado = Boolean(apiKey && remitente);

  async function enviar({ para, asunto, html, texto }) {
    if (!configurado) {
      if (produccion) {
        log.warn('[correo] BREVO_API_KEY o CORREO_REMITENTE sin configurar: no se envió el correo.');
      } else {
        log.info(`[correo] (sin Brevo, solo consola)\nPara: ${para}\nAsunto: ${asunto}\n\n${texto}`);
      }
      return { enviado: false };
    }
    const res = await fetchImpl(API_BREVO, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: remitente, name: remitenteNombre },
        to: [{ email: para }],
        subject: asunto,
        htmlContent: html,
        textContent: texto,
      }),
    });
    if (!res.ok) {
      const detalle = await res.text().catch(() => '');
      throw new Error(`Brevo respondió ${res.status}: ${detalle.slice(0, 200)}`);
    }
    return { enviado: true };
  }

  return { enviar, configurado };
}

module.exports = { crearCorreo, API_BREVO };
