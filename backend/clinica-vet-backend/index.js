require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const app = express();
const errorHandler = require('./src/middleware/errorHandler');
const {
  loginLimiter, registroLimiter, busquedaLimiter, recuperacionLimiter,
  loginCuentaLimiter, recuperacionCuentaLimiter,
} = require('./src/middleware/rateLimiters');

// Detrás de un proxy (Render, nginx) la IP real llega en X-Forwarded-For.
// Sin esto todos los usuarios "comparten" la IP del proxy y el límite de
// intentos de login bloquearía a la clínica entera. TRUST_PROXY = número
// de proxies delante de la app (en Render: 1).
if (process.env.TRUST_PROXY) {
  const saltos = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isNaN(saltos) ? process.env.TRUST_PROXY : saltos);
}

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      // La fuente Atkinson Hyperlegible viene de Google Fonts
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
      // QR del carnet (data:) y PDFs generados en el navegador (blob:)
      'img-src': ["'self'", 'data:', 'blob:'],
    },
  },
}));

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : ['http://localhost:3001', 'http://localhost:3000'];

/**
 * ¿La petición es del MISMO origen que la sirve?
 *
 * Detrás de un reverse-proxy (nginx sirviendo el front y /api en el mismo
 * dominio) el navegador incluye la cabecera `Origin` en los POST/PUT/DELETE
 * aunque NO sean cross-origin. Ese Origin coincide con el Host de la
 * petición, así que comparándolos se permite el mismo-origen sea cual sea
 * la IP o el dominio del despliegue — sin tener que enumerarlo en
 * CORS_ORIGIN (clave en el Learner Lab, donde la IP cambia por sesión).
 */
function esMismoOrigen(origin, host) {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// Forma delegada de `cors`: recibe el req, así se puede comparar Origin
// con Host (la forma `origin: (origin, cb)` no da acceso a la petición).
const corsDelegate = (req, callback) => {
  const origin = req.header('Origin');
  const permitido =
    !origin ||                                   // curl, Postman, same-origin GET
    allowedOrigins.includes(origin) ||           // orígenes configurados
    esMismoOrigen(origin, req.header('Host'));    // same-origin tras el proxy
  if (permitido) {
    callback(null, {
      origin: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      // El front lee el nombre del PDF de esta cabecera al descargar reportes
      exposedHeaders: ['Content-Disposition'],
      credentials: true,
    });
  } else {
    callback(new Error(`CORS: origen no permitido → ${origin}`));
  }
};

app.use(cors(corsDelegate));

// Webhook de Stripe ANTES de express.json(): la firma se calcula sobre el
// cuerpo crudo, y un JSON ya parseado no se puede volver a firmar igual.
const rutasSuscripcion = require('./src/routes/suscripcion');
app.use('/api/suscripcion/webhook', rutasSuscripcion.webhook);

app.use(express.json({ limit: '1mb' }));

// ── Health check (monitoreo / readiness) ──────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// ── Protección contra fuerza bruta en autenticación ──────────
app.use('/api/clinicas/login',    loginLimiter, loginCuentaLimiter);
app.use('/api/empleados/login',   loginLimiter, loginCuentaLimiter);
app.use('/api/clinicas/registro', registroLimiter);
app.use('/api/buscar',            busquedaLimiter);
app.use('/api/recuperacion',      recuperacionLimiter, recuperacionCuentaLimiter);

// ── Rutas públicas (sin sesión): carnet de vacunación ────────
app.use('/api/publico', require('./src/routes/publico'));

// ── Rutas SaaS Multi-tenant (Fase 1) ──────────────────────────
app.use('/api/clinicas',  require('./src/routes/clinicas'));
app.use('/api/empleados', require('./src/routes/empleados'));
app.use('/api/roles',     require('./src/routes/roles'));
app.use('/api/suscripcion', rutasSuscripcion);
app.use('/api/recuperacion', require('./src/routes/recuperacion'));

// ── Rutas existentes ──────────────────────────────────────────
app.use('/api/tutores', require('./src/routes/tutores'));
app.use('/api/pacientes', require('./src/routes/pacientes'));
app.use('/api/citas', require('./src/routes/citas'));
app.use('/api/estetica', require('./src/routes/estetica'));
app.use('/api/expedientes', require('./src/routes/expedientes'));
app.use('/api/consultas', require('./src/routes/consultas'));
app.use('/api/hospitalizaciones', require('./src/routes/hospitalizaciones'));
app.use('/api/cirugias', require('./src/routes/cirugias'));
// Vista unificada de hospitalización + cirugía (un solo episodio del animal)
app.use('/api/internamientos', require('./src/routes/internamientos'));
app.use('/api/anestesia', require('./src/routes/anestesia'));
app.use('/api/vacunas', require('./src/routes/vacunas'));
app.use('/api/reports', require('./src/routes/reports'));
app.use('/api/calculadora', require('./src/routes/calculadora'));
app.use('/api/notificaciones', require('./src/routes/notificaciones'));
app.use('/api/recordatorios',  require('./src/routes/recordatorios'));
app.use('/api/tratamiento',    require('./src/routes/tratamiento'));
app.use('/api/recibos',            require('./src/routes/recibos'));
app.use('/api/servicios-catalogo', require('./src/routes/servicios-catalogo'));
app.use('/api/dashboard',          require('./src/routes/dashboard'));
app.use('/api/inventario',         require('./src/routes/inventario'));
app.use('/api/stats',              require('./src/routes/stats'));

// ── Fase 4: innovación ────────────────────────────────────────
app.use('/api/buscar',             require('./src/routes/buscar'));

// ── 404 para rutas de API no encontradas ─────────────────────
app.use('/api', (req, res) => {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
});

// ── Frontend compilado (un solo servicio en producción) ──────
// Si existe el build de Vite se sirve desde aquí: la app y la API quedan
// en el mismo dominio (sin CORS ni una segunda URL que configurar).
// En desarrollo el front corre aparte con Vite y esta carpeta no existe.
// Solo en producción (o si se pide con FRONTEND_DIR): en desarrollo la
// carpeta build/ suele ser una copia vieja y confunde verla en :4000.
const FRONT_DIR = path.resolve(__dirname, process.env.FRONTEND_DIR || '../../frontend/clinica-vet-frontend/build');
const servirFront = process.env.NODE_ENV === 'production' || Boolean(process.env.FRONTEND_DIR);
if (servirFront && fs.existsSync(path.join(FRONT_DIR, 'index.html'))) {
  app.use(express.static(FRONT_DIR, {
    index: false,
    setHeaders(res, archivo) {
      // /assets/* lleva hash en el nombre: se puede cachear un año.
      // index.html y sw.js siempre se revalidan para que llegue cada versión nueva.
      if (archivo.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      else res.setHeader('Cache-Control', 'no-cache');
    },
  }));
  // Rutas de React Router (/agenda, /expediente/3…) → index.html
  app.use((req, res, next) => {
    if (req.method !== 'GET' || !req.accepts('html')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(FRONT_DIR, 'index.html'));
  });
  console.log(`Sirviendo el frontend desde ${FRONT_DIR}`);
}

// ── Middleware global de errores (debe ir al final) ──────────
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor en puerto ${PORT}`));
