const crypto = require('node:crypto');

/**
 * Cliente mínimo de la API de Stripe: solo lo que usa Vai-Vet
 * (Checkout, portal de facturación y consulta de suscripciones).
 *
 * Va con `fetch` y form-encoding en lugar del SDK oficial para no sumar
 * una dependencia por cuatro llamadas. `fetchImpl` se inyecta en tests.
 */
const API = 'https://api.stripe.com/v1';

/** { a: { b: [1] } } → "a[b][0]=1" (el formato que espera Stripe). */
function codificar(obj, prefijo = '', partes = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const clave = prefijo ? `${prefijo}[${k}]` : k;
    if (typeof v === 'object') codificar(v, clave, partes);
    else partes.push(`${encodeURIComponent(clave)}=${encodeURIComponent(String(v))}`);
  }
  return partes.join('&');
}

function crearClienteStripe({ secretKey, fetchImpl = fetch }) {
  if (!secretKey) throw new Error('Falta STRIPE_SECRET_KEY');

  async function llamar(metodo, ruta, params) {
    const opciones = {
      method: metodo,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    };
    if (params && metodo !== 'GET') opciones.body = codificar(params);
    const url = params && metodo === 'GET' ? `${API}${ruta}?${codificar(params)}` : `${API}${ruta}`;
    const res = await fetchImpl(url, opciones);
    const datos = await res.json();
    if (!res.ok) {
      const err = new Error(`Stripe: ${datos?.error?.message || res.status}`);
      err.status = 502;
      err.stripe = datos?.error;
      throw err;
    }
    return datos;
  }

  return {
    crearCheckout: (params) => llamar('POST', '/checkout/sessions', params),
    crearPortal: (params) => llamar('POST', '/billing_portal/sessions', params),
    obtenerSuscripcion: (id) => llamar('GET', `/subscriptions/${encodeURIComponent(id)}`),
    actualizarSuscripcion: (id, params) => llamar('POST', `/subscriptions/${encodeURIComponent(id)}`, params),
  };
}

/**
 * Verifica la cabecera `Stripe-Signature` de un webhook.
 * https://docs.stripe.com/webhooks#verify-manually
 *
 * @param {Buffer|string} cuerpo  cuerpo CRUDO de la petición (sin parsear)
 * @param {string} cabecera        "t=...,v1=...,v1=..."
 * @param {string} secreto         whsec_...
 * @returns {object} el evento ya parseado
 * @throws si la firma no coincide o es demasiado vieja (anti-replay)
 */
function verificarWebhook(cuerpo, cabecera, secreto, { toleranciaSeg = 300, ahora = Date.now() } = {}) {
  if (!cabecera || !secreto) throw new Error('Firma de webhook ausente');
  const partes = cabecera.split(',').map((p) => p.split('='));
  const t = partes.find(([k]) => k === 't')?.[1];
  const firmas = partes.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || firmas.length === 0) throw new Error('Firma de webhook mal formada');

  const texto = Buffer.isBuffer(cuerpo) ? cuerpo.toString('utf8') : String(cuerpo);
  const esperada = crypto.createHmac('sha256', secreto).update(`${t}.${texto}`).digest('hex');
  const ok = firmas.some((f) => f.length === esperada.length
    && crypto.timingSafeEqual(Buffer.from(f), Buffer.from(esperada)));
  if (!ok) throw new Error('Firma de webhook inválida');
  if (Math.abs(ahora / 1000 - Number(t)) > toleranciaSeg) throw new Error('Webhook fuera de tiempo');

  return JSON.parse(texto);
}

module.exports = { crearClienteStripe, verificarWebhook, codificar };
