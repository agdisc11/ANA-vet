const crypto = require('node:crypto');
const SuscripcionService = require('../../src/services/SuscripcionService');
const { verificarWebhook, codificar } = require('../../src/billing/stripe');
const {
  PagoRequeridoError, ForbiddenError, ServicioNoDisponibleError, ValidationError,
} = require('../../src/errors/ApiError');

const CLINICA = 4;
const SECRETO = 'whsec_prueba';
const PRECIOS = { clinica: 'price_clinica', hospital: 'price_hospital' };

function fakes({ clinica = {}, activos = 0, conAcceso = [], pagos = true, sub = {} } = {}) {
  const fila = {
    id: CLINICA, nombre: 'Demo', email: 'demo@x.mx', plan: 'basico',
    suscripcion_estado: 'ninguna', suscripcion_vence: null,
    stripe_customer_id: null, stripe_subscription_id: null, ...clinica,
  };
  const clinicaRepository = {
    obtenerSuscripcion: jest.fn(async () => fila),
    actualizarSuscripcion: jest.fn(async () => undefined),
    buscarIdPorStripeCustomer: jest.fn(async () => CLINICA),
  };
  const empleadoRepository = {
    contarActivos: jest.fn(async () => activos),
    idsConAcceso: jest.fn(async () => conAcceso),
  };
  const suscripcion = {
    id: 'sub_1', customer: 'cus_1', status: 'active', cancel_at_period_end: false,
    metadata: { clinica_id: String(CLINICA), plan: 'clinica' },
    items: { data: [{ id: 'si_1', price: { id: 'price_clinica' }, current_period_end: 1_800_000_000 }] },
    ...sub,
  };
  const stripe = pagos ? {
    crearCheckout: jest.fn(async () => ({ url: 'https://checkout.stripe.com/c/pay/x' })),
    crearPortal: jest.fn(async () => ({ url: 'https://billing.stripe.com/p/x' })),
    obtenerSuscripcion: jest.fn(async () => suscripcion),
    actualizarSuscripcion: jest.fn(async (id, p) => ({
      ...suscripcion, items: { data: [{ ...suscripcion.items.data[0], price: { id: p.items[0].price } }] },
    })),
  } : null;
  const service = new SuscripcionService({
    clinicaRepository, empleadoRepository, pagos: stripe,
    config: { precios: PRECIOS, webhookSecret: SECRETO, verificarWebhook },
    reloj: () => new Date('2026-11-29T12:00:00Z'),
  });
  return { service, clinicaRepository, empleadoRepository, stripe };
}

function firmar(evento, t = Math.floor(Date.now() / 1000)) {
  const cuerpo = Buffer.from(JSON.stringify(evento));
  const v1 = crypto.createHmac('sha256', SECRETO).update(`${t}.${cuerpo}`).digest('hex');
  return { cuerpo, firma: `t=${t},v1=${v1}` };
}

describe('límite de usuarios', () => {
  test('Básico con 1 usuario: hay lugar; con 2: 402', async () => {
    await expect(fakes({ activos: 1 }).service.verificarCupo(CLINICA)).resolves.toBeUndefined();
    await expect(fakes({ activos: 2 }).service.verificarCupo(CLINICA)).rejects.toBeInstanceOf(PagoRequeridoError);
  });

  test('plan Clínica vigente sube el límite a 8', async () => {
    const clinica = { plan: 'clinica', suscripcion_estado: 'activa' };
    await expect(fakes({ clinica, activos: 7 }).service.verificarCupo(CLINICA)).resolves.toBeUndefined();
    await expect(fakes({ clinica, activos: 8 }).service.verificarCupo(CLINICA)).rejects.toBeInstanceOf(PagoRequeridoError);
  });

  test('acceso: dentro del límite entra cualquiera', async () => {
    const { service, empleadoRepository } = fakes({ activos: 2 });
    await expect(service.verificarAcceso(CLINICA, 99)).resolves.toBeUndefined();
    expect(empleadoRepository.idsConAcceso).not.toHaveBeenCalled();
  });

  test('acceso: con más usuarios que el plan, solo entran los primeros', async () => {
    const { service, empleadoRepository } = fakes({ activos: 6, conAcceso: [1, 2] });
    await expect(service.verificarAcceso(CLINICA, 2)).resolves.toBeUndefined();
    await expect(service.verificarAcceso(CLINICA, 5)).rejects.toBeInstanceOf(ForbiddenError);
    expect(empleadoRepository.idsConAcceso).toHaveBeenCalledWith(CLINICA, 2);
  });

  test('estado incluye catálogo y si el pago en línea está activo', async () => {
    const r = await fakes({ activos: 2 }).service.estado(CLINICA);
    expect(r).toMatchObject({ plan: 'basico', limite_usuarios: 2, puede_agregar: false, pagos_en_linea: true });
    expect(r.planes.map((p) => p.clave)).toEqual(['basico', 'clinica', 'hospital']);
    expect((await fakes({ pagos: false }).service.estado(CLINICA)).pagos_en_linea).toBe(false);
  });
});

describe('contratar', () => {
  test('sin Stripe configurado: 503', async () => {
    await expect(fakes({ pagos: false }).service.contratar(CLINICA, 'clinica', { urlApp: 'http://a' }))
      .rejects.toBeInstanceOf(ServicioNoDisponibleError);
  });

  test('primera vez: Checkout con la clínica en client_reference_id y metadata', async () => {
    const { service, stripe } = fakes();
    const r = await service.contratar(CLINICA, 'clinica', { urlApp: 'https://app.mx' });
    expect(r).toEqual({ url: 'https://checkout.stripe.com/c/pay/x' });
    expect(stripe.crearCheckout).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'subscription',
      line_items: { 0: { price: 'price_clinica', quantity: 1 } },
      client_reference_id: CLINICA,
      customer_email: 'demo@x.mx',
      success_url: 'https://app.mx/suscripcion?pago=ok',
      subscription_data: { metadata: { clinica_id: CLINICA, plan: 'clinica' } },
    }));
  });

  test('ya con suscripción: cambia el precio en Stripe y guarda el plan nuevo', async () => {
    const { service, stripe, clinicaRepository } = fakes({
      clinica: { plan: 'clinica', suscripcion_estado: 'activa', stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_1' },
    });
    const r = await service.contratar(CLINICA, 'hospital', { urlApp: 'https://app.mx' });
    expect(r).toEqual({ actualizado: true });
    expect(stripe.crearCheckout).not.toHaveBeenCalled();
    expect(stripe.actualizarSuscripcion).toHaveBeenCalledWith('sub_1', expect.objectContaining({
      items: { 0: { id: 'si_1', price: 'price_hospital' } },
    }));
    expect(clinicaRepository.actualizarSuscripcion).toHaveBeenCalledWith(CLINICA, expect.objectContaining({ plan: 'hospital' }));
  });

  test('portal sin pagos previos: 400', async () => {
    await expect(fakes().service.portal(CLINICA, { urlApp: 'x' })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('webhook', () => {
  test('firma inválida: 400 y no toca la clínica', async () => {
    const { service, clinicaRepository } = fakes();
    const { cuerpo } = firmar({ type: 'checkout.session.completed' });
    await expect(service.procesarWebhook(cuerpo, 't=1,v1=deadbeef')).rejects.toBeInstanceOf(ValidationError);
    expect(clinicaRepository.actualizarSuscripcion).not.toHaveBeenCalled();
  });

  test('checkout completado: pide la suscripción a Stripe y activa el plan', async () => {
    const { service, stripe, clinicaRepository } = fakes();
    const { cuerpo, firma } = firmar({
      type: 'checkout.session.completed',
      data: { object: { mode: 'subscription', subscription: 'sub_1', client_reference_id: String(CLINICA) } },
    });
    await expect(service.procesarWebhook(cuerpo, firma)).resolves.toEqual({ procesado: true });
    expect(stripe.obtenerSuscripcion).toHaveBeenCalledWith('sub_1');
    expect(clinicaRepository.actualizarSuscripcion).toHaveBeenCalledWith(CLINICA, {
      plan: 'clinica',
      suscripcion_estado: 'activa',
      suscripcion_vence: new Date(1_800_000_000 * 1000),
      stripe_customer_id: 'cus_1',
      stripe_subscription_id: 'sub_1',
    });
  });

  test('suscripción cancelada: regresa a Básico', async () => {
    const { service, clinicaRepository } = fakes({ sub: { status: 'canceled' } });
    const { cuerpo, firma } = firmar({ type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', metadata: {} } } });
    await service.procesarWebhook(cuerpo, firma);
    expect(clinicaRepository.actualizarSuscripcion).toHaveBeenCalledWith(CLINICA, expect.objectContaining({
      plan: 'basico', suscripcion_estado: 'cancelada',
    }));
  });

  test('cobro fallido: queda vencida (la gracia la decide el dominio)', async () => {
    const { service, clinicaRepository } = fakes({ sub: { status: 'past_due' } });
    const { cuerpo, firma } = firmar({ type: 'invoice.payment_failed', data: { object: { subscription: 'sub_1' } } });
    await service.procesarWebhook(cuerpo, firma);
    expect(clinicaRepository.actualizarSuscripcion).toHaveBeenCalledWith(CLINICA, expect.objectContaining({
      plan: 'clinica', suscripcion_estado: 'vencida',
    }));
  });

  test('eventos que no son de suscripción se ignoran', async () => {
    const { service, stripe } = fakes();
    const { cuerpo, firma } = firmar({ type: 'customer.created', data: { object: {} } });
    await expect(service.procesarWebhook(cuerpo, firma)).resolves.toEqual({ procesado: false });
    expect(stripe.obtenerSuscripcion).not.toHaveBeenCalled();
  });
});

describe('billing/stripe', () => {
  test('rechaza firmas viejas (replay)', () => {
    const { cuerpo, firma } = firmar({ type: 'x' }, Math.floor(Date.now() / 1000) - 3600);
    expect(() => verificarWebhook(cuerpo, firma, SECRETO)).toThrow(/fuera de tiempo/);
  });

  test('codifica objetos anidados como espera Stripe', () => {
    expect(codificar({ line_items: { 0: { price: 'p', quantity: 1 } }, a: null }))
      .toBe('line_items%5B0%5D%5Bprice%5D=p&line_items%5B0%5D%5Bquantity%5D=1');
  });
});
