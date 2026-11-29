const S = require('../../src/domain/Suscripcion');

const HOY = new Date('2026-11-29T12:00:00Z');
const dias = (n) => new Date(HOY.getTime() + n * 86_400_000);

describe('Suscripcion.planEfectivo', () => {
  test('sin plan o Básico → Básico', () => {
    expect(S.planEfectivo({}, HOY)).toBe('basico');
    expect(S.planEfectivo({ plan: 'basico', suscripcion_estado: 'activa' }, HOY)).toBe('basico');
    expect(S.planEfectivo({ plan: 'inventado', suscripcion_estado: 'activa' }, HOY)).toBe('basico');
  });

  test('activa sin fecha (cortesía) aplica indefinidamente', () => {
    expect(S.planEfectivo({ plan: 'clinica', suscripcion_estado: 'activa', suscripcion_vence: null }, HOY)).toBe('clinica');
  });

  test('activa con fecha: aplica hasta vencer más la gracia', () => {
    const c = (vence) => ({ plan: 'hospital', suscripcion_estado: 'activa', suscripcion_vence: vence });
    expect(S.planEfectivo(c(dias(10)), HOY)).toBe('hospital');
    expect(S.planEfectivo(c(dias(-(S.DIAS_GRACIA - 1))), HOY)).toBe('hospital');
    expect(S.planEfectivo(c(dias(-(S.DIAS_GRACIA + 1))), HOY)).toBe('basico');
  });

  test('vencida (cobro fallido): solo dentro de la gracia; sin fecha no da nada', () => {
    expect(S.planEfectivo({ plan: 'clinica', suscripcion_estado: 'vencida', suscripcion_vence: dias(-1) }, HOY)).toBe('clinica');
    expect(S.planEfectivo({ plan: 'clinica', suscripcion_estado: 'vencida', suscripcion_vence: dias(-30) }, HOY)).toBe('basico');
    expect(S.planEfectivo({ plan: 'clinica', suscripcion_estado: 'vencida', suscripcion_vence: null }, HOY)).toBe('basico');
  });

  test('cancelada o ninguna → Básico', () => {
    expect(S.planEfectivo({ plan: 'clinica', suscripcion_estado: 'cancelada', suscripcion_vence: dias(5) }, HOY)).toBe('basico');
    expect(S.planEfectivo({ plan: 'clinica', suscripcion_estado: 'ninguna' }, HOY)).toBe('basico');
  });
});

describe('Suscripcion límites y resumen', () => {
  test('Básico permite 2, Hospital no tiene límite', () => {
    expect(S.limiteUsuarios({}, HOY)).toBe(2);
    expect(S.limiteUsuarios({ plan: 'hospital', suscripcion_estado: 'activa' }, HOY)).toBeNull();
    expect(S.hayCupo(2, 1)).toBe(true);
    expect(S.hayCupo(2, 2)).toBe(false);
    expect(S.hayCupo(null, 500)).toBe(true);
  });

  test('resumen marca usuarios en pausa cuando el plan venció', () => {
    const r = S.resumen({ plan: 'clinica', suscripcion_estado: 'vencida', suscripcion_vence: dias(-30) }, 6, HOY);
    expect(r).toMatchObject({
      plan: 'basico', plan_contratado: 'clinica', vencido: true,
      limite_usuarios: 2, usuarios_activos: 6, usuarios_en_pausa: 4, puede_agregar: false,
    });
  });

  test('estados de Stripe', () => {
    expect(S.estadoDesdeStripe('active')).toBe('activa');
    expect(S.estadoDesdeStripe('active', true)).toBe('por_vencer');
    expect(S.estadoDesdeStripe('trialing')).toBe('activa');
    expect(S.estadoDesdeStripe('past_due')).toBe('vencida');
    expect(S.estadoDesdeStripe('canceled')).toBe('cancelada');
    expect(S.estadoDesdeStripe('paused')).toBe('vencida');
  });
});
