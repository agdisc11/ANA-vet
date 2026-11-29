/**
 * Planes de Vai-Vet y reglas de la suscripción de una clínica.
 *
 * Aquí vive la ÚNICA definición de cuántos usuarios de personal permite
 * cada plan y cuánto cuesta. "Usuario" = cuenta de empleado activa; la
 * cuenta de la clínica (el dueño/administrador) no cuenta.
 *
 * El precio que se cobra de verdad lo define Stripe (STRIPE_PRICE_*);
 * `precioMensual` es el que se muestra en pantalla y debe coincidir.
 */
const PLANES = Object.freeze({
  basico: Object.freeze({
    clave: 'basico',
    nombre: 'Básico',
    maxUsuarios: 2,
    precioMensual: 0,
    descripcion: 'Para empezar: el dueño y hasta 2 personas del equipo.',
  }),
  clinica: Object.freeze({
    clave: 'clinica',
    nombre: 'Clínica',
    maxUsuarios: 8,
    precioMensual: 4500,
    descripcion: 'Para una clínica con turnos: veterinarios, recepción, auxiliares y estética.',
  }),
  hospital: Object.freeze({
    clave: 'hospital',
    nombre: 'Hospital',
    maxUsuarios: null, // sin límite
    precioMensual: 7500,
    descripcion: 'Sin límite de usuarios, para hospitales y clínicas con varias sucursales.',
  }),
});

const PLAN_GRATIS = 'basico';
const PLANES_DE_PAGO = Object.freeze(['clinica', 'hospital']);

/**
 * Días que se sigue respetando el plan después de la fecha de vencimiento
 * mientras el cobro se reintenta (Stripe reintenta la tarjeta varios
 * días). Pasado este margen la clínica vuelve a los límites del Básico.
 */
const DIAS_GRACIA = 5;
const MS_DIA = 86_400_000;

const ESTADOS = Object.freeze(['ninguna', 'activa', 'por_vencer', 'vencida', 'cancelada']);

function esPlan(clave) {
  return Object.prototype.hasOwnProperty.call(PLANES, clave);
}

function aFecha(valor) {
  if (valor == null) return null;
  const f = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(f.getTime()) ? null : f;
}

/**
 * Plan que de verdad aplica hoy, según lo pagado.
 *   - activa / por_vencer: hasta `vence` + gracia (sin fecha = indefinido,
 *     p. ej. una cortesía dada a mano).
 *   - vencida (el cobro falló): solo dentro de la gracia.
 *   - ninguna / cancelada: Básico.
 * @param {{plan, suscripcion_estado, suscripcion_vence}} clinica
 * @param {Date} ahora
 * @returns {string} clave del plan
 */
function planEfectivo(clinica, ahora = new Date()) {
  const plan = clinica?.plan;
  if (!esPlan(plan) || plan === PLAN_GRATIS) return PLAN_GRATIS;

  const estado = clinica.suscripcion_estado;
  const vence = aFecha(clinica.suscripcion_vence);
  const dentroDePlazo = vence ? ahora.getTime() <= vence.getTime() + DIAS_GRACIA * MS_DIA : null;

  if (estado === 'activa' || estado === 'por_vencer') {
    return vence ? (dentroDePlazo ? plan : PLAN_GRATIS) : plan;
  }
  if (estado === 'vencida') return dentroDePlazo ? plan : PLAN_GRATIS;
  return PLAN_GRATIS;
}

/** Límite de usuarios de personal; null = sin límite. */
function limiteUsuarios(clinica, ahora = new Date()) {
  return PLANES[planEfectivo(clinica, ahora)].maxUsuarios;
}

/** ¿Cabe un usuario más? (limite null = siempre) */
function hayCupo(limite, activos) {
  return limite == null || activos < limite;
}

/**
 * Estado de Stripe → estado propio.
 * https://docs.stripe.com/api/subscriptions/object#subscription_object-status
 */
function estadoDesdeStripe(status, cancelaAlFinal = false) {
  if (status === 'active' || status === 'trialing') return cancelaAlFinal ? 'por_vencer' : 'activa';
  if (status === 'past_due' || status === 'unpaid' || status === 'incomplete') return 'vencida';
  if (status === 'canceled' || status === 'incomplete_expired') return 'cancelada';
  return 'vencida'; // paused u otro estado nuevo: no dar más de lo pagado
}

/** Lo que ve el administrador en "Plan y pagos". */
function resumen(clinica, usuariosActivos, ahora = new Date()) {
  const efectivo = planEfectivo(clinica, ahora);
  const contratado = esPlan(clinica?.plan) ? clinica.plan : PLAN_GRATIS;
  const limite = PLANES[efectivo].maxUsuarios;
  return {
    plan: efectivo,
    plan_contratado: contratado,
    estado: ESTADOS.includes(clinica?.suscripcion_estado) ? clinica.suscripcion_estado : 'ninguna',
    vence: aFecha(clinica?.suscripcion_vence)?.toISOString() ?? null,
    // Pagó un plan que ya no aplica (cobro fallido pasado de la gracia)
    vencido: contratado !== PLAN_GRATIS && efectivo === PLAN_GRATIS,
    limite_usuarios: limite,
    usuarios_activos: usuariosActivos,
    usuarios_en_pausa: limite == null ? 0 : Math.max(0, usuariosActivos - limite),
    puede_agregar: hayCupo(limite, usuariosActivos),
    administrado_en_stripe: Boolean(clinica?.stripe_customer_id),
  };
}

function catalogo() {
  return Object.values(PLANES).map((p) => ({
    clave: p.clave,
    nombre: p.nombre,
    max_usuarios: p.maxUsuarios,
    precio_mensual: p.precioMensual,
    descripcion: p.descripcion,
  }));
}

module.exports = {
  PLANES, PLAN_GRATIS, PLANES_DE_PAGO, DIAS_GRACIA, ESTADOS,
  esPlan, planEfectivo, limiteUsuarios, hayCupo, estadoDesdeStripe, resumen, catalogo,
};
