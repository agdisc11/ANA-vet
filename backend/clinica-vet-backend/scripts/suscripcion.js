#!/usr/bin/env node
/**
 * Plan de una clínica a mano: para cobros por transferencia o efectivo,
 * cortesías, o para revisar cómo está una clínica.
 *
 *   node scripts/suscripcion.js lista
 *   node scripts/suscripcion.js ver <clinica_id>
 *   node scripts/suscripcion.js <clinica_id> clinica 1      → plan Clínica, pagado 1 mes desde hoy
 *                                                            (o desde su vencimiento, si aún no vence)
 *   node scripts/suscripcion.js <clinica_id> hospital 12    → Hospital por 12 meses
 *   node scripts/suscripcion.js <clinica_id> clinica sin-fecha  → sin vencimiento (cortesía)
 *   node scripts/suscripcion.js <clinica_id> basico         → regresa al Básico (2 usuarios)
 *   node scripts/suscripcion.js <clinica_id> desvincular-stripe
 *        → borra el cliente/suscripción de Stripe guardados y deja el
 *          Básico. Úsalo al pasar de las claves de prueba a las reales:
 *          los IDs de prueba no existen en la cuenta activa.
 *
 * No toca a las clínicas que pagan con Stripe: esas las sincroniza el
 * webhook (el script avisa si se intenta).
 */
require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');
const Suscripcion = require('../src/domain/Suscripcion');

function fecha(d) {
  return d ? new Date(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : 'sin fecha';
}

async function mostrar(c, filas) {
  for (const f of filas) {
    const efectivo = Suscripcion.planEfectivo(f);
    const limite = Suscripcion.PLANES[efectivo].maxUsuarios;
    console.log(
      `#${f.id} ${f.nombre}\n`
      + `   plan ${Suscripcion.PLANES[f.plan]?.nombre ?? f.plan} (${f.suscripcion_estado}), vence ${fecha(f.suscripcion_vence)}\n`
      + `   aplica hoy: ${Suscripcion.PLANES[efectivo].nombre} → ${f.usuarios}/${limite ?? '∞'} usuarios`
      + `${f.stripe_subscription_id ? `\n   cobro con Stripe: ${f.stripe_subscription_id}` : ''}`
    );
  }
}

(async () => {
  const [a, b, c3] = process.argv.slice(2);
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER, password: process.env.DB_PASS, database: process.env.DB_NAME,
  });
  const SELECT = `SELECT c.id, c.nombre, c.plan, c.suscripcion_estado, c.suscripcion_vence, c.stripe_subscription_id,
                         (SELECT COUNT(*) FROM empleados e WHERE e.clinica_id = c.id AND e.activo = 1) AS usuarios
                  FROM clinicas c`;
  try {
    if (!a || a === 'lista') {
      const [filas] = await db.query(`${SELECT} ORDER BY c.id`);
      await mostrar(db, filas);
      return;
    }
    const id = Number(a === 'ver' ? b : a);
    const [[clinica]] = await db.query(`${SELECT} WHERE c.id = ?`, [id]);
    if (!clinica) throw new Error(`No existe la clínica #${id}`);
    if (a === 'ver') { await mostrar(db, [clinica]); return; }

    if (b === 'desvincular-stripe') {
      await db.query(
        `UPDATE clinicas SET plan = 'basico', suscripcion_estado = 'ninguna', suscripcion_vence = NULL,
                stripe_customer_id = NULL, stripe_subscription_id = NULL WHERE id = ?`,
        [id]
      );
      const [[despues]] = await db.query(`${SELECT} WHERE c.id = ?`, [id]);
      console.log('✔ Desvinculada de Stripe (los cobros previos en Stripe no se tocan)');
      await mostrar(db, [despues]);
      return;
    }

    const plan = b;
    if (!Suscripcion.esPlan(plan)) throw new Error(`Plan desconocido: ${plan}. Usa: ${Object.keys(Suscripcion.PLANES).join(', ')}`);
    if (clinica.stripe_subscription_id) {
      throw new Error('Esta clínica paga con Stripe: cambia su plan desde el panel de Stripe, el webhook lo sincroniza.');
    }

    let cambios;
    if (plan === Suscripcion.PLAN_GRATIS) {
      cambios = { plan, suscripcion_estado: 'ninguna', suscripcion_vence: null };
    } else if (c3 === 'sin-fecha') {
      cambios = { plan, suscripcion_estado: 'activa', suscripcion_vence: null };
    } else {
      const meses = Number(c3 || 1);
      if (!Number.isInteger(meses) || meses < 1) throw new Error('Meses debe ser un entero ≥ 1 (o "sin-fecha")');
      // Si renueva antes de vencer, los meses se suman a lo ya pagado
      const hoy = new Date();
      const vigente = clinica.plan === plan && clinica.suscripcion_vence && new Date(clinica.suscripcion_vence) > hoy;
      const desde = vigente ? new Date(clinica.suscripcion_vence) : hoy;
      const vence = new Date(desde);
      vence.setMonth(vence.getMonth() + meses);
      cambios = { plan, suscripcion_estado: 'activa', suscripcion_vence: vence };
    }
    await db.query(
      'UPDATE clinicas SET plan = ?, suscripcion_estado = ?, suscripcion_vence = ? WHERE id = ?',
      [cambios.plan, cambios.suscripcion_estado, cambios.suscripcion_vence, id]
    );
    const [[despues]] = await db.query(`${SELECT} WHERE c.id = ?`, [id]);
    console.log('✔ Listo');
    await mostrar(db, [despues]);
  } finally {
    await db.end();
  }
})().catch((e) => { console.error('✖', e.message); process.exit(1); });
