#!/usr/bin/env node
/**
 * Prueba de concurrencia del agendado (evidencia para Bases de Datos
 * Avanzadas).
 *
 * Dispara N peticiones SIMULTÁNEAS que intentan agendar la MISMA franja
 * horaria con el MISMO veterinario. La regla de negocio dice que solo una
 * puede quedar; el resto debe recibir 409 Conflict.
 *
 *   node scripts/prueba-concurrencia.js [N]
 *
 * ── Qué demuestra ───────────────────────────────────────────
 * Comprobar-y-luego-insertar en dos operaciones sueltas es una condición
 * de carrera: las N peticiones consultan a la vez, ninguna ve todavía la
 * cita de las otras, todas concluyen "no hay traslape" y todas insertan.
 * El resultado son N citas encimadas para el mismo veterinario.
 *
 * La corrección mete la consulta y el INSERT en una transacción y añade
 * FOR UPDATE, con lo que InnoDB toma next-key locks sobre el rango del
 * índice (empleado_id, fecha): las demás transacciones se bloquean hasta
 * que la primera confirma, y entonces sí ven la cita y detectan el choque.
 *
 * Sale con código 1 si queda más de una cita, para poder usarlo en CI.
 */

const API_BASE = process.env.API_BASE || 'http://localhost:4000/api';
const CLINICA_EMAIL = process.env.CLINICA_EMAIL || 'demo@anavet.local';
const CLINICA_PASSWORD = process.env.CLINICA_PASSWORD || 'DemoAnaVet2026!';
const INTENTOS = Number(process.argv[2]) || 8;

const VERDE = '\x1b[32m', ROJO = '\x1b[31m', GRIS = '\x1b[90m', AMARILLO = '\x1b[33m', RESET = '\x1b[0m';

async function pedir(metodo, ruta, { token, body } = {}) {
  const res = await fetch(API_BASE + ruta, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const texto = await res.text();
  let datos;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  return { status: res.status, datos };
}

async function main() {
  console.log('ANA-vet · prueba de concurrencia del agendado');
  console.log(`${GRIS}  ${INTENTOS} peticiones simultáneas por la misma franja${RESET}\n`);

  const login = await pedir('POST', '/clinicas/login', {
    body: { email: CLINICA_EMAIL, password: CLINICA_PASSWORD },
  });
  if (login.status !== 200) {
    console.error(`${ROJO}No se pudo iniciar sesión. ¿Corriste seed-demo.js?${RESET}`);
    process.exit(1);
  }
  const token = login.datos.token;

  const pacientes = (await pedir('GET', '/pacientes', { token })).datos;
  const veterinarios = (await pedir('GET', '/citas/veterinarios', { token })).datos;
  const vet = veterinarios[0];
  if (!vet) {
    console.error(`${ROJO}No hay veterinarios. Corre seed-demo.js.${RESET}`);
    process.exit(1);
  }

  // Una fecha lejana y propia de la prueba, para no chocar con la demo
  const fecha = '2027-03-15';
  const hora = '09:00';

  // Limpieza de corridas anteriores
  const previas = (await pedir('GET', `/citas?desde=${fecha}&hasta=${fecha}`, { token })).datos;
  for (const c of previas.filter((x) => String(x.motivo || '').startsWith('CONCURRENCIA'))) {
    await pedir('DELETE', `/citas/${c.id}`, { token });
  }

  console.log(`${GRIS}  veterinario: ${vet.nombre} ${vet.apellidos} · ${fecha} ${hora}${RESET}`);

  // Todas se lanzan sin await intermedio: salen a la vez
  const resultados = await Promise.all(
    Array.from({ length: INTENTOS }, (_, i) =>
      pedir('POST', '/citas', {
        token,
        body: {
          paciente_id: pacientes[i % pacientes.length].id,
          empleado_id: vet.id,
          fecha,
          hora_inicio: hora,
          duracion_min: 30,
          tipo: 'consulta',
          motivo: `CONCURRENCIA intento ${i + 1}`,
        },
      })
    )
  );

  const creadas = resultados.filter((r) => r.status === 201);
  const conflictos = resultados.filter((r) => r.status === 409);
  const otros = resultados.filter((r) => r.status !== 201 && r.status !== 409);

  console.log('\n── Respuestas ──');
  console.log(`  ${creadas.length ? VERDE : ROJO}${creadas.length} creadas (201)${RESET}`);
  console.log(`  ${GRIS}${conflictos.length} rechazadas por traslape (409)${RESET}`);
  if (otros.length) {
    console.log(`  ${AMARILLO}${otros.length} con otro estado: ${[...new Set(otros.map((o) => o.status))].join(', ')}${RESET}`);
    otros.slice(0, 2).forEach((o) => console.log(`    ${GRIS}${JSON.stringify(o.datos)}${RESET}`));
  }

  // La verdad está en la base, no en las respuestas
  const enAgenda = (await pedir('GET', `/citas?desde=${fecha}&hasta=${fecha}`, { token })).datos
    .filter((c) => String(c.motivo || '').startsWith('CONCURRENCIA'));

  console.log('\n── Estado real en la base ──');
  console.log(`  citas de la prueba que quedaron: ${enAgenda.length}`);
  enAgenda.forEach((c) => console.log(`    ${GRIS}#${c.id} ${String(c.hora_inicio).slice(0, 5)} · ${c.motivo}${RESET}`));

  const ok = enAgenda.length === 1;
  console.log('');
  if (ok) {
    console.log(`${VERDE}═══════════════════════════════════════════════${RESET}`);
    console.log(`${VERDE}  Solo 1 cita quedó agendada. Sin traslapes.${RESET}`);
    console.log(`${VERDE}═══════════════════════════════════════════════${RESET}`);
  } else {
    console.log(`${ROJO}═══════════════════════════════════════════════${RESET}`);
    console.log(`${ROJO}  ${enAgenda.length} citas encimadas: la carrera NO está cerrada.${RESET}`);
    console.log(`${ROJO}═══════════════════════════════════════════════${RESET}`);
  }

  for (const c of enAgenda) await pedir('DELETE', `/citas/${c.id}`, { token });
  console.log(`${GRIS}  (citas de prueba eliminadas)${RESET}`);

  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(`${ROJO}✗ ERROR: ${err.message}${RESET}`);
  process.exit(1);
});
