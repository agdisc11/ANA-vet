#!/usr/bin/env node
/**
 * Puebla la clínica demo para que se vea como una clínica EN USO.
 *
 *   node scripts/poblar-demo.js
 *
 * Se ejecuta sobre la clínica que ya creó seed-demo.js y le añade
 * volumen: más tutores, pacientes, consultas, vacunas, internamientos,
 * recibos y —lo más visible en una demostración— una agenda con citas
 * repartidas en el pasado, HOY y las próximas semanas.
 *
 * ── Diferencia con benchmark-consultas.js ───────────────────
 * Aquel genera "PacienteCarga1..N" para medir rendimiento; da igual cómo
 * se lea. Este es para que un cliente lo mire de frente, así que los
 * nombres, razas, motivos y textos clínicos tienen que ser creíbles: un
 * expediente que dice "Carga sintética" arruina la demostración.
 *
 * Todo entra por la API, no por INSERT directo: así pasa por las mismas
 * validaciones y reglas de negocio que usará el cliente, y de paso sirve
 * de prueba de humo.
 *
 * Idempotencia: si detecta que ya se pobló, aborta salvo FORCE=1.
 *
 * Se puede correr por fases para retomar si algo falla a medias:
 *   SOLO=agenda,recibos node scripts/poblar-demo.js
 * Fases: tutores, pacientes, consultas, vacunas, internamiento, agenda, recibos
 */

const API_BASE = process.env.API_BASE || 'http://localhost:4000/api';
const CLINICA_EMAIL = process.env.CLINICA_EMAIL || 'demo@anavet.local';
const CLINICA_PASSWORD = process.env.CLINICA_PASSWORD || 'DemoAnaVet2026!';
const FORCE = process.env.FORCE === '1';

// Fases a ejecutar. Sin SOLO se ejecutan todas.
const FASES = process.env.SOLO ? new Set(process.env.SOLO.split(',').map((s) => s.trim())) : null;
const hacer = (fase) => !FASES || FASES.has(fase);

const VERDE = '\x1b[32m', ROJO = '\x1b[31m', GRIS = '\x1b[90m', AMARILLO = '\x1b[33m', RESET = '\x1b[0m';

let token = null;

async function api(metodo, ruta, cuerpo) {
  const res = await fetch(API_BASE + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await res.text();
  let datos; try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  if (!res.ok) {
    const err = new Error(`${metodo} ${ruta} → ${res.status}: ${datos?.error ?? texto}`);
    err.status = res.status;
    throw err;
  }
  return datos;
}

// Generador con semilla: dos corridas producen la misma clínica
let semilla = 990809;
const azar = () => { semilla = (semilla * 1103515245 + 12345) & 0x7fffffff; return semilla / 0x7fffffff; };
const elegir = (l) => l[Math.floor(azar() * l.length)];
const entero = (a, b) => a + Math.floor(azar() * (b - a + 1));
const quizas = (p) => azar() < p;
const enDias = (n) => {
  const d = new Date(Date.now() + n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ── Catálogos realistas ─────────────────────────────────────
const NOMBRES = ['María Guadalupe', 'José Luis', 'Ana Karen', 'Juan Carlos', 'Alejandra', 'Ricardo', 'Fernanda', 'Miguel Ángel', 'Claudia', 'Jorge', 'Verónica', 'Eduardo', 'Mariana', 'Sergio', 'Adriana', 'Raúl', 'Paola', 'Héctor', 'Cecilia', 'Arturo', 'Brenda', 'Iván', 'Lucía', 'Óscar', 'Rosa María', 'Emilio'];
const APELLIDOS = ['Hernández López', 'García Martínez', 'Pérez Sánchez', 'Ramírez Torres', 'Flores Jiménez', 'Gómez Cruz', 'Díaz Morales', 'Reyes Aguilar', 'Ortiz Vargas', 'Castillo Romero', 'Núñez Guzmán', 'Silva Mendoza', 'Rojas Delgado', 'Cortés Ibarra', 'Peña Salazar', 'Vega Contreras'];
const COLONIAS = ['Centro', 'Las Palmas', 'Terán', 'Albania Baja', 'Real del Bosque', 'Los Laguitos', 'Penipak', 'Xamaipak', 'La Herradura', 'El Retiro'];

const PERROS = ['Firulais', 'Rocky', 'Max', 'Toby', 'Canela', 'Nube', 'Bruno', 'Lola', 'Zeus', 'Kira', 'Chispa', 'Duque', 'Maya', 'Thor', 'Frida', 'Coco', 'Bobby', 'Nala', 'Simón', 'Chelsea', 'Balto', 'Motita'];
const GATOS = ['Michi', 'Pelusa', 'Simba', 'Luna', 'Garfield', 'Nieve', 'Sombra', 'Minina', 'Tom', 'Cleo', 'Manchas', 'Pantera'];
const RAZAS_PERRO = ['Labrador', 'Pastor Alemán', 'Chihuahua', 'French Poodle', 'Bulldog Francés', 'Beagle', 'Schnauzer', 'Pug', 'Husky Siberiano', 'Golden Retriever', 'Criollo', 'Pitbull', 'Cocker Spaniel', 'Dálmata'];
const RAZAS_GATO = ['Siamés', 'Persa', 'Maine Coon', 'Angora', 'Criollo', 'Bengalí'];

const MOTIVOS = [
  ['Chequeo general y desparasitación', 'Paciente activo, apetito normal. Última desparasitación hace 4 meses.', 'Paciente clínicamente sano.', 'Desparasitante de amplio espectro VO dosis única.'],
  ['Vómito y decaimiento', 'Dos episodios de vómito en 24 h. Come menos de lo habitual.', 'Gastritis leve, probable dietética.', 'Fluidoterapia SC. Dieta blanda 3 días.'],
  ['Prurito y lesiones en piel', 'Rascado constante desde hace 2 semanas. Sin cambio de alimento.', 'Dermatitis alérgica. Descartar ectoparásitos.', 'Antihistamínico 7 días. Baño con champú medicado semanal.'],
  ['Cojera de miembro posterior', 'Cojera de 3 días tras juego intenso. Sin heridas visibles.', 'Esguince. Descartar lesión de ligamento cruzado.', 'Meloxicam 5 días. Reposo estricto 10 días.'],
  ['Otitis / sacudida de cabeza', 'Sacude la cabeza y se rasca la oreja derecha hace una semana.', 'Otitis externa bacteriana.', 'Limpieza ótica y gotas con antibiótico 10 días.'],
  ['Control de peso', 'Tutor preocupado por sobrepeso. Alimentación libre.', 'Sobrepeso leve.', 'Plan de alimentación controlada. Alimento light.'],
  ['Primera consulta de cachorro', 'Recién adoptado. Sin antecedentes de vacunación.', 'Paciente sano; inicia esquema preventivo.', 'Primera dosis de vacuna múltiple y desparasitación.'],
  ['Revisión dental', 'Mal aliento y sarro visible. Come más lento.', 'Enfermedad periodontal grado 2.', 'Se programa profilaxis dental bajo anestesia.'],
  ['Herida por mordedura', 'Pelea con otro perro ayer por la tarde.', 'Herida punzante en región cervical.', 'Limpieza, sutura y antibiótico 7 días.'],
  ['Conjuntivitis', 'Ojo derecho con secreción desde hace 3 días.', 'Conjuntivitis bacteriana.', 'Gotas oftálmicas con antibiótico 7 días.'],
];

const VACUNAS = [
  ['Antirrábica', 'Zoetis'], ['Séxtuple canina', 'MSD'], ['Triple felina', 'Virbac'],
  ['Bordetella', 'Boehringer'], ['Múltiple canina (refuerzo)', 'MSD'], ['Leucemia felina', 'Virbac'],
];

const CIRUGIAS = [
  ['Ovariohisterectomía electiva', 'Abordaje por línea media ventral. Ayuno de 8 h previo.'],
  ['Orquiectomía', 'Técnica cerrada, abordaje prescrotal.'],
  ['Profilaxis dental', 'Ultrasonido y pulido. Extracción de piezas móviles.'],
  ['Extracción de masa cutánea', 'Exéresis con márgenes de 1 cm. Se envía a histopatología.'],
  ['Osteosíntesis de fémur', 'Reducción abierta y fijación con placa.'],
  ['Enterotomía por cuerpo extraño', 'Laparotomía exploratoria. Se prevé 90 min de quirófano.'],
];

const HOSPITALIZACIONES = [
  ['Gastroenteritis hemorrágica con deshidratación del 8%.', 'Rehidratación IV y dieta blanda progresiva.', 'Ringer lactato, maropitant SID.'],
  ['Insuficiencia renal aguda. Azotemia marcada.', 'Fluidoterapia y monitoreo de electrolitos cada 12 h.', 'Fluidoterapia IV, protector gástrico.'],
  ['Politraumatismo por atropellamiento.', 'Estabilización, analgesia y radiografías de control.', 'Analgesia multimodal, oxígeno.'],
  ['Piómetra. Descarga vulvar purulenta.', 'Estabilización prequirúrgica.', 'Antibioterapia IV, fluidos.'],
  ['Parvovirosis canina confirmada.', 'Aislamiento, soporte intensivo.', 'Fluidoterapia, antiemético, antibiótico.'],
];

const SERVICIOS = [
  ['Consulta general', 350], ['Consulta de urgencia', 550], ['Vacunación', 280],
  ['Desparasitación', 180], ['Limpieza dental', 1800], ['Radiografía', 650],
  ['Hemograma completo', 480], ['Química sanguínea', 720], ['Hospitalización por día', 900],
  ['Esterilización', 2200], ['Curación y sutura', 750], ['Ultrasonido abdominal', 850],
];

const TIPOS_CITA = ['consulta', 'vacunacion', 'revision', 'cirugia', 'hospitalizacion', 'estetica'];

const log = (m) => console.log(m);
const paso = (m) => console.log(`\n${AMARILLO}▶ ${m}${RESET}`);

async function main() {
  log('ANA-vet · poblando la demo con datos realistas');

  const sesion = await api('POST', '/clinicas/login', { email: CLINICA_EMAIL, password: CLINICA_PASSWORD });
  token = sesion.token;
  log(`${GRIS}  clínica ${sesion.clinica.id} · ${sesion.clinica.nombre}${RESET}`);

  const tutoresPrevios = await api('GET', '/tutores');
  if (tutoresPrevios.length > 12 && !FORCE && !FASES) {
    log(`\n${AMARILLO}Ya hay ${tutoresPrevios.length} tutores: parece poblada.${RESET}`);
    log(`${GRIS}  Para añadir otra tanda: FORCE=1${RESET}`);
    log(`${GRIS}  Para completar solo lo que falta: SOLO=agenda,recibos${RESET}`);
    return;
  }
  if (FASES) log(`${GRIS}  fases: ${[...FASES].join(', ')}${RESET}`);

  const empleados = await api('GET', '/empleados');
  const vets = empleados.filter((e) => e.rol_nombre === 'Veterinario').map((e) => e.id);
  const todos = empleados.map((e) => e.id);

  // ── Tutores ───────────────────────────────────────────────
  paso('Tutores');
  const tutores = [];
  for (let i = 0; hacer('tutores') && i < 24; i++) {
    const nombre = elegir(NOMBRES);
    const apellidos = elegir(APELLIDOS);
    const tel = `961${entero(1000000, 9999999)}`;
    const r = await api('POST', '/tutores', {
      nombre, apellidos, telefono: tel, whatsapp: tel,
      correo: `${nombre.split(' ')[0].toLowerCase()}.${apellidos.split(' ')[0].toLowerCase()}${i}@gmail.com`,
      direccion: `${elegir(['Av.', 'Calle', 'Blvd.'])} ${elegir(['Central', 'Juárez', 'Las Flores', 'Palenque', 'Chiapas'])} ${entero(10, 900)}, ${elegir(COLONIAS)}, Tuxtla Gutiérrez`,
    });
    tutores.push(r.id);
  }
  // Las fases posteriores necesitan la lista completa, se hayan creado
  // ahora o en una corrida anterior
  if (!tutores.length) tutores.push(...(await api('GET', '/tutores')).map((t) => t.id));
  log(`  ${tutores.length} tutores`);

  // ── Pacientes ─────────────────────────────────────────────
  paso('Pacientes');
  const pacientes = [];
  for (let i = 0; hacer('pacientes') && i < 46; i++) {
    const esPerro = quizas(0.65);
    const r = await api('POST', '/pacientes', {
      tutor_id: elegir(tutores),
      nombre: elegir(esPerro ? PERROS : GATOS),
      especie: esPerro ? 'Perro' : 'Gato',
      raza: elegir(esPerro ? RAZAS_PERRO : RAZAS_GATO),
      sexo: quizas(0.5) ? 'Macho' : 'Hembra',
      fecha_nacimiento: enDias(-entero(90, 4200)),
      esquemas_preventivos: elegir(['Completo', 'Completo', 'Incompleto']),
      ...(quizas(0.3) ? { microchip: `9000080${entero(10000000, 99999999)}` } : {}),
    });
    pacientes.push(r.id);
  }
  if (!pacientes.length) pacientes.push(...(await api('GET', '/pacientes')).map((p) => p.id));
  log(`  ${pacientes.length} pacientes`);

  // ── Expedientes ───────────────────────────────────────────
  paso('Expedientes y consultas');
  const expedientes = {};
  const conExpediente = pacientes.slice(0, 38);
  // /expedientes/activo reutiliza el existente, así que es idempotente
  for (const p of conExpediente) {
    const r = await api('POST', '/expedientes/activo', { paciente_id: p });
    expedientes[p] = r.id;
  }

  let consultas = 0;
  for (const p of hacer('consultas') ? conExpediente : []) {
    for (let n = 0; n < entero(1, 3); n++) {
      const [motivo, anamnesis, dx, tratamiento] = elegir(MOTIVOS);
      await api('POST', '/consultas', {
        expediente_id: expedientes[p],
        empleado_id: elegir(vets),
        fecha: enDias(-entero(1, 400)),
        motivo, anamnesis,
        examen_fisico: `FC ${entero(70, 140)} lpm, FR ${entero(16, 34)} rpm, T° ${(37.8 + azar() * 1.6).toFixed(1)} °C, mucosas rosadas, TLLC < 2s. Peso ${(2 + azar() * 33).toFixed(1)} kg. Condición corporal ${entero(2, 4)}/5.`,
        dx_presuntivo: dx,
        tratamiento,
        indicaciones: elegir(['Revaloración en 10 días.', 'Continuar dieta actual. Control en 6 meses.', 'Vigilar apetito e hidratación.', 'Reposo y evitar ejercicio intenso.']),
      });
      consultas++;
    }
  }
  log(`  ${Object.keys(expedientes).length} expedientes · ${consultas} consultas`);

  // ── Vacunas ───────────────────────────────────────────────
  paso('Vacunas');
  let vacunas = 0;
  for (const p of hacer('vacunas') ? pacientes.slice(0, 34) : []) {
    for (let n = 0; n < entero(1, 3); n++) {
      const [nombre, fabricante] = elegir(VACUNAS);
      const aplicacion = -entero(10, 700);
      await api('POST', '/vacunas', {
        paciente_id: p, nombre, fabricante,
        fecha_aplicacion: enDias(aplicacion),
        proxima_dosis: enDias(aplicacion + 365),
        via_administracion: 'Subcutánea',
        dosis: elegir(['1 ml', '0.5 ml']),
        lote: `${nombre.slice(0, 3).toUpperCase()}-${entero(2025, 2026)}-${String.fromCharCode(65 + entero(0, 25))}`,
      });
      vacunas++;
    }
  }
  log(`  ${vacunas} aplicaciones`);

  // ── Internamiento ─────────────────────────────────────────
  paso('Hospitalizaciones y cirugías');
  const ESTADOS = ['programado', 'en_proceso', 'en_proceso', 'recuperacion', 'alta', 'alta'];
  let hosp = 0;
  for (const p of hacer('internamiento') ? conExpediente.slice(0, 14) : []) {
    const [historia, abordaje, tratamiento] = elegir(HOSPITALIZACIONES);
    const estado = elegir(ESTADOS);
    const ingreso = -entero(1, 120);
    await api('POST', '/hospitalizaciones', {
      expediente_id: expedientes[p],
      empleados_ids: [elegir(vets), elegir(todos)],
      fecha_ingreso: enDias(ingreso),
      estado,
      ...(estado === 'alta' ? { fecha_alta: enDias(ingreso + entero(2, 8)), tipo_alta: elegir(['Curación', 'Mejoría']) } : {}),
      historia_clinica: historia,
      abordaje_hospitalario: abordaje,
      tratamiento_intrahospitalario: tratamiento,
      abordaje_diagnostico: 'Hemograma, química sanguínea y radiografías de control.',
    });
    hosp++;
  }

  let cx = 0;
  for (const p of hacer('internamiento') ? conExpediente.slice(14, 30) : []) {
    const [procedimiento, plan] = elegir(CIRUGIAS);
    const estado = elegir(ESTADOS);
    const fecha = estado === 'programado' ? entero(1, 20) : -entero(1, 150);
    const r = await api('POST', '/cirugias', {
      expediente_id: expedientes[p],
      empleados_ids: vets,
      fecha: enDias(fecha),
      estado,
      ...(estado === 'alta' ? { fecha_alta: enDias(fecha + entero(7, 14)) } : {}),
      procedimiento, plan_quirurgico: plan,
      consentimiento: 'Firmado por el tutor previo al procedimiento.',
      notas: estado === 'programado' ? 'Pendiente de realizar.' : 'Sin complicaciones transoperatorias.',
    });
    await api('POST', '/anestesia', {
      cirugia_id: r.id,
      protocolo: elegir(['Propofol + isoflurano', 'TIVA', 'Inhalatoria']),
      farmacos: 'Acepromacina, propofol, isoflurano, meloxicam',
      dosis: `Propofol ${entero(3, 5)} mg/kg IV a efecto`,
      observaciones: `ASA ${elegir(['I', 'I', 'II'])}. Recuperación anestésica tranquila.`,
    });
    cx++;
  }
  log(`  ${hosp} hospitalizaciones · ${cx} cirugías`);

  // ── Agenda ────────────────────────────────────────────────
  // Lo primero que se ve en una demostración. Se reparte en pasado, HOY
  // y próximas semanas, y las de hoy quedan en estados distintos para
  // que el tablero de "Flujo del día" tenga tarjetas en las 3 columnas.
  paso('Agenda');
  let citas = 0;
  let choques = 0;

  /**
   * Duración fija de 30 min y franjas alineadas a la media hora: con
   * duraciones variables una cita de 45 min invade la franja siguiente y
   * el backend la rechaza por traslape — que es justo lo que debe hacer.
   *
   * Aun así se tolera el 409: el veterinario se elige al azar y dos
   * intentos pueden coincidir. Un choque es comportamiento correcto del
   * sistema, no un fallo del poblador, así que se salta y se sigue.
   */
  const agendar = async (dias, hora, tipo, estado = null) => {
    try {
      const r = await api('POST', '/citas', {
        paciente_id: elegir(pacientes),
        empleado_id: elegir(vets),
        fecha: enDias(dias),
        hora_inicio: hora,
        duracion_min: 30,
        tipo,
        motivo: elegir(MOTIVOS)[0],
      });
      if (estado) await api('PUT', `/citas/${r.id}/estado`, { estado });
      citas++;
      return true;
    } catch (err) {
      if (err.status === 409) { choques++; return false; }
      throw err;
    }
  };

  // HOY: reparto por estados para que el tablero se vea vivo
  const HOY = [
    ['08:00', 'consulta', 'atendida'], ['08:30', 'vacunacion', 'atendida'],
    ['09:00', 'consulta', 'atendida'], ['09:30', 'revision', 'en_sala'],
    ['10:00', 'consulta', 'en_sala'], ['10:30', 'vacunacion', 'confirmada'],
    ['11:00', 'consulta', 'confirmada'], ['11:30', 'estetica', null],
    ['12:00', 'consulta', null], ['13:00', 'revision', null],
    ['16:00', 'consulta', null], ['17:00', 'vacunacion', null],
  ];
  for (const [hora, tipo, estado] of (hacer('agenda') ? HOY : [])) {
    await agendar(0, hora, tipo, estado);
    await agendar(0, hora, tipo, estado);
  }

  // Pasado: historial de agenda
  for (let d = -21; hacer('agenda') && d < 0; d++) {
    for (let n = 0; n < entero(1, 4); n++) {
      await agendar(d, `${String(entero(8, 18)).padStart(2, '0')}:${elegir(['00', '30'])}`, elegir(TIPOS_CITA), elegir(['atendida', 'atendida', 'no_asistio', 'cancelada']));
    }
  }
  // Futuro: la agenda por delante
  for (let d = 1; hacer('agenda') && d <= 21; d++) {
    for (let n = 0; n < entero(1, 4); n++) {
      await agendar(d, `${String(entero(8, 18)).padStart(2, '0')}:${elegir(['00', '30'])}`, elegir(TIPOS_CITA), quizas(0.4) ? 'confirmada' : null);
    }
  }
  log(`  ${citas} citas (pasado, hoy y 3 semanas por delante)`);
  if (choques) log(`  ${GRIS}${choques} intentos rechazados por traslape — el sistema haciendo su trabajo${RESET}`);

  // ── Recibos ───────────────────────────────────────────────
  paso('Recibos');
  let recibos = 0;
  for (const p of hacer('recibos') ? conExpediente.slice(0, 22) : []) {
    const items = [];
    for (let n = 0; n < entero(1, 4); n++) {
      const [nombre, precio] = elegir(SERVICIOS);
      items.push({ nombre_servicio: nombre, precio_unitario: precio, cantidad: entero(1, 2) });
    }
    const r = await api('POST', '/recibos', {
      paciente_id: p,
      expediente_id: expedientes[p],
      empleado_id: elegir(todos),
      fecha: enDias(-entero(0, 60)),
      motivo_consulta: elegir(MOTIVOS)[0],
      items,
    });
    // El controlador devuelve `recibo_id`, no `id`
    if (quizas(0.75)) await api('PUT', `/recibos/${r.recibo_id}`, { status: 'finalizado' });
    recibos++;
  }
  log(`  ${recibos} recibos`);

  // ── Resumen ───────────────────────────────────────────────
  const tablero = await api('GET', '/internamientos');
  const agendaHoy = await api('GET', `/citas?desde=${enDias(0)}&hasta=${enDias(0)}`);

  log(`\n${VERDE}═══════════════════════════════════════════════${RESET}`);
  log(`${VERDE}  Demo poblada${RESET}`);
  log(`  Tutores ${tutores.length} · Pacientes ${pacientes.length} · Consultas ${consultas}`);
  log(`  Vacunas ${vacunas} · Internamientos ${tablero.episodios.length} · Recibos ${recibos}`);
  log(`  Citas ${citas}, de ellas ${agendaHoy.length} HOY`);
  log(`  Estados del tablero: ${Object.entries(tablero.conteos).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  log(`${VERDE}═══════════════════════════════════════════════${RESET}`);
}

main().catch((err) => {
  console.error(`\n${ROJO}✗ ${err.message}${RESET}`);
  process.exit(1);
});
