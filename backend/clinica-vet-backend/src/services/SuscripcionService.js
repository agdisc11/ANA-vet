const Suscripcion = require('../domain/Suscripcion');
const {
  NotFoundError, ValidationError, ForbiddenError, PagoRequeridoError, ServicioNoDisponibleError,
} = require('../errors/ApiError');

/**
 * Plan y suscripción de la clínica: cuántos usuarios puede tener, el
 * cobro con Stripe y la sincronización por webhooks.
 *
 * Fuente de verdad del cobro: Stripe. Esta clase nunca "cree" lo que
 * dice el navegador al volver del pago; solo los webhooks firmados (y la
 * suscripción que se vuelve a pedir a Stripe) cambian el plan.
 *
 * Sin STRIPE_SECRET_KEY (`pagos` = null) todo sigue funcionando: los
 * límites se aplican y el plan se activa a mano con
 * scripts/suscripcion.js (transferencia, efectivo, cortesía).
 */
class SuscripcionService {
  #clinicas;
  #empleados;
  #pagos;
  #config;
  #reloj;

  /**
   * @param {object} deps
   * @param {object|null} deps.pagos   cliente de src/billing/stripe.js, o null
   * @param {object} deps.config       { precios: { clinica, hospital }, webhookSecret, verificarWebhook, ventasWhatsapp }
   * @param {() => Date} [deps.reloj]
   */
  constructor({ clinicaRepository, empleadoRepository, pagos = null, config = {}, reloj = () => new Date() }) {
    this.#clinicas = clinicaRepository;
    this.#empleados = empleadoRepository;
    this.#pagos = pagos;
    this.#config = { precios: {}, ...config };
    this.#reloj = reloj;
  }

  get pagosEnLinea() {
    return Boolean(this.#pagos && Suscripcion.PLANES_DE_PAGO.some((p) => this.#config.precios[p]));
  }

  async #clinica(clinicaId) {
    const c = await this.#clinicas.obtenerSuscripcion(clinicaId);
    if (!c) throw new NotFoundError('Clínica no encontrada');
    return c;
  }

  /** Estado completo para la pantalla "Plan y pagos". */
  async estado(clinicaId) {
    const [clinica, activos] = await Promise.all([
      this.#clinica(clinicaId),
      this.#empleados.contarActivos(clinicaId),
    ]);
    return {
      ...Suscripcion.resumen(clinica, activos, this.#reloj()),
      planes: Suscripcion.catalogo(),
      pagos_en_linea: this.pagosEnLinea,
      ventas_whatsapp: this.#config.ventasWhatsapp || null,
    };
  }

  /**
   * Antes de dar de alta (o reactivar) a alguien del personal.
   * @throws {PagoRequeridoError} si el plan ya no tiene lugar
   */
  async verificarCupo(clinicaId) {
    const [clinica, activos] = await Promise.all([
      this.#clinica(clinicaId),
      this.#empleados.contarActivos(clinicaId),
    ]);
    const limite = Suscripcion.limiteUsuarios(clinica, this.#reloj());
    if (Suscripcion.hayCupo(limite, activos)) return;
    const plan = Suscripcion.PLANES[Suscripcion.planEfectivo(clinica, this.#reloj())];
    throw new PagoRequeridoError(
      `Tu plan ${plan.nombre} permite ${limite} ${limite === 1 ? 'usuario' : 'usuarios'} y ya los tienes. `
      + 'Cambia de plan en "Plan y pagos" para agregar a más personas, o desactiva a alguien que ya no lo use.'
    );
  }

  /**
   * Al iniciar sesión un empleado. Si la clínica tiene más usuarios de
   * los que cubre su plan (dejó de pagar, bajó de plan), solo entran los
   * primeros: los demás quedan en pausa, sin borrar nada.
   * @throws {ForbiddenError}
   */
  async verificarAcceso(clinicaId, empleadoId) {
    const clinica = await this.#clinica(clinicaId);
    const limite = Suscripcion.limiteUsuarios(clinica, this.#reloj());
    if (limite == null) return;
    const activos = await this.#empleados.contarActivos(clinicaId);
    if (activos <= limite) return;
    const conAcceso = await this.#empleados.idsConAcceso(clinicaId, limite);
    if (conAcceso.includes(Number(empleadoId))) return;
    throw new ForbiddenError(
      'Tu usuario está en pausa: la clínica tiene más usuarios de los que cubre su plan. '
      + 'Pide al administrador que renueve el plan o libere un lugar.'
    );
  }

  // ── Cobro en línea (Stripe) ─────────────────────────────────

  #exigirPagos() {
    if (!this.pagosEnLinea) {
      throw new ServicioNoDisponibleError('El pago en línea aún no está activado. Contacta a Vai-Vet para cambiar de plan.');
    }
  }

  /**
   * Contratar o cambiar de plan.
   *  - Sin suscripción en Stripe → sesión de Checkout ({ url }).
   *  - Con suscripción vigente → se cambia el precio ahí mismo, con
   *    prorrateo ({ actualizado: true }).
   */
  async contratar(clinicaId, plan, { urlApp }) {
    this.#exigirPagos();
    if (!Suscripcion.PLANES_DE_PAGO.includes(plan)) throw new ValidationError('Plan no válido');
    const precio = this.#config.precios[plan];
    if (!precio) throw new ServicioNoDisponibleError(`El plan ${Suscripcion.PLANES[plan].nombre} aún no tiene precio configurado.`);

    const clinica = await this.#clinica(clinicaId);

    if (clinica.stripe_subscription_id) {
      const actual = await this.#pagos.obtenerSuscripcion(clinica.stripe_subscription_id);
      if (!['canceled', 'incomplete_expired'].includes(actual.status)) {
        if (clinica.plan === plan && actual.status === 'active' && !actual.cancel_at_period_end) {
          return { actualizado: true };
        }
        const item = actual.items?.data?.[0];
        const nueva = await this.#pagos.actualizarSuscripcion(actual.id, {
          items: { 0: { id: item?.id, price: precio } },
          cancel_at_period_end: false,
          proration_behavior: 'create_prorations',
          metadata: { clinica_id: clinicaId, plan },
        });
        await this.#aplicar(clinicaId, nueva);
        return { actualizado: true };
      }
    }

    const sesion = await this.#pagos.crearCheckout({
      mode: 'subscription',
      line_items: { 0: { price: precio, quantity: 1 } },
      success_url: `${urlApp}/suscripcion?pago=ok`,
      cancel_url: `${urlApp}/suscripcion?pago=cancelado`,
      client_reference_id: clinicaId,
      ...(clinica.stripe_customer_id ? { customer: clinica.stripe_customer_id } : { customer_email: clinica.email }),
      allow_promotion_codes: true,
      locale: 'es-419',
      metadata: { clinica_id: clinicaId, plan },
      subscription_data: { metadata: { clinica_id: clinicaId, plan } },
    });
    return { url: sesion.url };
  }

  /** Portal de Stripe: tarjeta, facturas, cancelar. */
  async portal(clinicaId, { urlApp }) {
    this.#exigirPagos();
    const clinica = await this.#clinica(clinicaId);
    if (!clinica.stripe_customer_id) throw new ValidationError('Todavía no hay pagos registrados para esta clínica.');
    const sesion = await this.#pagos.crearPortal({
      customer: clinica.stripe_customer_id,
      return_url: `${urlApp}/suscripcion`,
    });
    return { url: sesion.url };
  }

  /**
   * Webhook de Stripe. Verifica la firma y, para cualquier evento que
   * toque una suscripción, vuelve a pedirla a Stripe y guarda su estado
   * actual: así da igual el orden o si un evento llega dos veces.
   * @returns {{ procesado: boolean }}
   */
  async procesarWebhook(cuerpoCrudo, firma) {
    if (!this.#pagos || !this.#config.webhookSecret) throw new ServicioNoDisponibleError('Webhook no configurado');
    let evento;
    try {
      evento = this.#config.verificarWebhook(cuerpoCrudo, firma, this.#config.webhookSecret);
    } catch (e) {
      throw new ValidationError(e.message);
    }

    const obj = evento.data?.object ?? {};
    let suscripcionId = null;
    let clinicaId = null;

    if (evento.type === 'checkout.session.completed' && obj.mode === 'subscription') {
      suscripcionId = obj.subscription;
      clinicaId = Number(obj.client_reference_id || obj.metadata?.clinica_id) || null;
    } else if (evento.type?.startsWith('customer.subscription.')) {
      suscripcionId = obj.id;
      clinicaId = Number(obj.metadata?.clinica_id) || null;
    } else if (evento.type === 'invoice.paid' || evento.type === 'invoice.payment_failed') {
      suscripcionId = obj.subscription ?? obj.parent?.subscription_details?.subscription ?? null;
    } else {
      return { procesado: false };
    }
    if (!suscripcionId) return { procesado: false };

    const sub = await this.#pagos.obtenerSuscripcion(suscripcionId);
    clinicaId = clinicaId
      || Number(sub.metadata?.clinica_id)
      || await this.#clinicas.buscarIdPorStripeCustomer(sub.customer);
    if (!clinicaId) return { procesado: false };

    await this.#aplicar(clinicaId, sub);
    return { procesado: true };
  }

  /** Guarda en la clínica lo que dice una suscripción de Stripe. */
  async #aplicar(clinicaId, sub) {
    const item = sub.items?.data?.[0];
    const precio = item?.price?.id;
    const planPorPrecio = Object.entries(this.#config.precios).find(([, id]) => id && id === precio)?.[0];
    const plan = planPorPrecio || (Suscripcion.esPlan(sub.metadata?.plan) ? sub.metadata.plan : null);
    const estado = Suscripcion.estadoDesdeStripe(sub.status, sub.cancel_at_period_end);
    // Desde la API 2025-03 el periodo vive en cada item, no en la suscripción
    const finPeriodo = item?.current_period_end ?? sub.current_period_end;

    await this.#clinicas.actualizarSuscripcion(clinicaId, {
      plan: estado === 'cancelada' ? Suscripcion.PLAN_GRATIS : (plan ?? undefined),
      suscripcion_estado: estado,
      suscripcion_vence: finPeriodo ? new Date(finPeriodo * 1000) : null,
      stripe_customer_id: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id,
      stripe_subscription_id: sub.id,
    });
  }
}

module.exports = SuscripcionService;
