import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { ThemeProvider } from './ThemeContext';
import { SelectedAnimalProvider } from './SelectedAnimalContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ConfirmProvider } from './context/ConfirmContext';

import ErrorBoundary from './components/ErrorBoundary';
import Sidebar from './components/Sidebar';
import PageLayout from './components/PageLayout';
import CommandPalette from './components/CommandPalette';
import AgendarRapidoModal from './components/AgendarRapidoModal';
import { PageLoader } from './components/Loaders';
import { PERMISOS } from './auth/permisos';

// Páginas públicas/ligeras → carga inmediata
import NotFound from './pages/NotFound';
import Login from './pages/Login';
import RegistroClinica from './pages/RegistroClinica';
import RecuperarPassword from './pages/RecuperarPassword';
import RestablecerPassword from './pages/RestablecerPassword';
// Carnet público: sin sesión ni layout de la app (lo abre el tutor desde el QR)
const CarnetPublico = lazy(() => import('./pages/CarnetPublico'));
// Documentos legales: públicos, se pueden leer con o sin sesión
const Terminos = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terminos })));
const Privacidad = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacidad })));

// Páginas protegidas → carga diferida (code-splitting por ruta).
// El bundle inicial deja de incluir jsPDF (Recibo) y las 10
// calculadoras: solo se descargan al entrar a esas vistas.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Agenda = lazy(() => import('./pages/Agenda'));
const Tutores = lazy(() => import('./pages/Tutores'));
const Pacientes = lazy(() => import('./pages/Pacientes'));
const Expediente = lazy(() => import('./pages/Expediente'));
const Consulta = lazy(() => import('./pages/Consulta'));
// Hospitalización y cirugía se unificaron en el módulo Internamiento
const Internamientos = lazy(() => import('./pages/Internamientos'));
const InternamientoDetalle = lazy(() => import('./pages/InternamientoDetalle'));
const Vacunas = lazy(() => import('./pages/Vacunas'));
const ConsultasRegistro = lazy(() => import('./pages/ConsultasRegistro'));
const VacunasRegistro = lazy(() => import('./pages/VacunasRegistro'));
const Reportes = lazy(() => import('./pages/Reportes'));
const Recordatorios = lazy(() => import('./pages/Recordatorios'));
const FlujoDelDia = lazy(() => import('./pages/FlujoDelDia'));
const HojaTratamiento = lazy(() => import('./pages/HojaTratamiento'));
const Calculadora = lazy(() => import('./pages/Calculadora'));
const Empleados = lazy(() => import('./pages/Empleados'));
const Recibo = lazy(() => import('./pages/Recibo'));
const Inventario = lazy(() => import('./pages/Inventario'));
const Estetica = lazy(() => import('./pages/Estetica'));
const Suscripcion = lazy(() => import('./pages/Suscripcion'));

// ─────────────────────────────────────────────────────────────
// ProtectedRoute — Redirige al Login si no hay sesión activa
// ─────────────────────────────────────────────────────────────
function ProtectedRoute({ children }) {
  const { isLoggedIn } = useAuth();
  const { pathname } = useLocation();

  if (!isLoggedIn) {
    // Guarda la ruta intentada para redirigir después del login (opcional)
    return <Navigate to="/login" state={{ from: pathname }} replace />;
  }

  return children;
}

// ─────────────────────────────────────────────────────────────
// PublicRoute — Redirige al inicio del rol si ya hay sesión activa
// (evita que un usuario logueado vea el Login)
// ─────────────────────────────────────────────────────────────
function PublicRoute({ children }) {
  const { isLoggedIn, inicio } = useAuth();

  if (isLoggedIn) {
    return <Navigate to={inicio} replace />;
  }

  return children;
}

// ─────────────────────────────────────────────────────────────
// RutaProtegida — Exige un permiso concreto para entrar a la vista.
//
// Ocultar el link del menú no basta: cualquiera puede escribir la URL.
// Sin el permiso se manda al inicio del rol en vez de a una pantalla de
// error — la ruta no es "inválida", simplemente no es su trabajo.
// (El backend rechaza igual la petición: esto es solo la capa de UI.)
// ─────────────────────────────────────────────────────────────
function RutaProtegida({ permiso, children }) {
  const { puede, inicio } = useAuth();

  if (!puede(permiso)) return <Navigate to={inicio} replace />;

  return children;
}

/** Vistas de la cuenta de la clínica (el dueño), no de un rol de empleado. */
function SoloClinica({ children }) {
  const { tipo, inicio } = useAuth();
  if (tipo !== 'clinica') return <Navigate to={inicio} replace />;
  return children;
}

/** Atajo: vista con layout estándar + permiso requerido. */
const protegida = (permiso, elemento) => (
  <RutaProtegida permiso={permiso}>
    <PageLayout>{elemento}</PageLayout>
  </RutaProtegida>
);

/**
 * Las URLs viejas /hospitalizacion/:p/:e y /cirugia/:p/:e llevan a la
 * pestaña equivalente del módulo unificado, conservando los ids.
 */
function RedirigirAInternamiento({ tab }) {
  const { pacienteId, expedienteId } = useParams();
  return <Navigate to={`/internamiento/${pacienteId}/${expedienteId}?tab=${tab}`} replace />;
}

/** Prefijo de ruta → nombre de la sección (el mismo del menú lateral). */
const TITULOS = [
  ['/agenda', 'Agenda'], ['/flujo', 'Flujo del día'], ['/recordatorios', 'Recordatorios'],
  ['/pacientes', 'Pacientes'], ['/tutores', 'Tutores'], ['/expediente', 'Expediente'],
  ['/consultas', 'Consultas'], ['/consulta', 'Consultas'], ['/internamiento', 'Internamiento'], ['/estetica', 'Estética'],
  ['/tratamiento', 'Hoja de tratamiento'], ['/vacunas', 'Vacunas'], ['/calculadora', 'Calculadoras'],
  ['/recibo', 'Recibo'], ['/reportes', 'Reportes'], ['/inventario', 'Inventario'],
  ['/empleados', 'Empleados'], ['/suscripcion', 'Plan y pagos'], ['/', 'Inicio'],
];

// ─────────────────────────────────────────────────────────────
// AppShell — Layout principal con Sidebar (solo rutas protegidas)
// Responsivo: en pantallas < lg el sidebar se convierte en un
// drawer accesible mediante el botón de menú del header móvil.
// ─────────────────────────────────────────────────────────────
function AppShell() {
  const { pathname } = useLocation();
  const isCalculadora = pathname === '/calculadora';
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [agendarOpen, setAgendarOpen] = useState(false);

  // Cierra el drawer al navegar a otra ruta
  useEffect(() => { setMobileNavOpen(false); }, [pathname]);

  // Título de la pestaña por sección: con varias pestañas abiertas en
  // recepción, "Vai-Vet" a secas no dice cuál es cuál.
  useEffect(() => {
    const seccion = TITULOS.find(([prefijo]) => (prefijo === '/' ? pathname === '/' : pathname.startsWith(prefijo)));
    document.title = seccion ? `${seccion[1]} | Vai-Vet` : 'Vai-Vet';
  }, [pathname]);

  // Estable: el CommandPalette la usa como dependencia de su listener
  // de teclado, y una función nueva por render lo re-suscribiría siempre.
  const cerrarPalette = useCallback(() => setPaletteOpen(false), []);
  const cerrarAgendar = useCallback(() => setAgendarOpen(false), []);
  const abrirAgendar = useCallback(() => setAgendarOpen(true), []);

  // Atajo global de la búsqueda (Fase 4.1). Se registra una sola vez y
  // vive en el shell para que funcione desde cualquier página.
  // preventDefault evita que el navegador abra SU barra de búsqueda.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key?.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((abierto) => !abierto);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      <Sidebar
        mobileOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        onOpenSearch={() => setPaletteOpen(true)}
        onAgendar={abrirAgendar}
      />
      <CommandPalette open={paletteOpen} onClose={cerrarPalette} onAgendar={abrirAgendar} />
      {/* Agendar sin salir de la pantalla en la que se está */}
      <AgendarRapidoModal abierta={agendarOpen} onCerrar={cerrarAgendar} />
      {/*
        Si estamos en /calculadora: overflow-hidden (Calculadora maneja su propio scroll interno).
        En cualquier otra ruta: overflow-y-auto (scroll normal de página).
      */}
      <main className={`flex-1 min-h-0 flex flex-col ${isCalculadora ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        {/* Header móvil con botón de menú (solo < lg) */}
        <div className="lg:hidden sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5">
          <button
            onClick={() => setMobileNavOpen(true)}
            aria-label="Abrir menú"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="text-sm font-bold text-slate-800 dark:text-slate-100">Vai-Vet</span>
          <button
            onClick={() => setPaletteOpen(true)}
            aria-label="Buscar"
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>
        </div>
        <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Calculadora: ocupa todo el espacio disponible y gestiona su propio scroll */}
          <Route
            path="/calculadora"
            element={<RutaProtegida permiso={PERMISOS.CLINICO_EDITAR}><Calculadora /></RutaProtegida>}
          />

          {/* Resto de rutas: contenedor con padding estándar */}
          <Route path="/" element={<PageLayout><Dashboard /></PageLayout>} />
          <Route path="/agenda" element={protegida(PERMISOS.AGENDA_VER, <Agenda />)} />
          <Route path="/flujo" element={protegida(PERMISOS.AGENDA_VER, <FlujoDelDia />)} />
          <Route path="/tutores" element={protegida(PERMISOS.TUTORES_VER, <Tutores />)} />
          <Route path="/pacientes" element={protegida(PERMISOS.PACIENTES_VER, <Pacientes />)} />
          <Route path="/consultas" element={protegida(PERMISOS.CLINICO_EDITAR, <ConsultasRegistro />)} />
          <Route path="/vacunas" element={protegida(PERMISOS.VACUNAS_VER, <VacunasRegistro />)} />
          <Route path="/reportes" element={protegida(PERMISOS.REPORTES_VER, <Reportes />)} />
          <Route path="/recordatorios" element={protegida(PERMISOS.AGENDA_VER, <Recordatorios />)} />
          <Route path="/inventario" element={protegida(PERMISOS.INVENTARIO_VER, <Inventario />)} />
          <Route path="/empleados" element={protegida(PERMISOS.PERSONAL, <Empleados />)} />
          <Route path="/suscripcion" element={<SoloClinica><PageLayout><Suscripcion /></PageLayout></SoloClinica>} />
          <Route path="/estetica" element={protegida(PERMISOS.ESTETICA_VER, <Estetica />)} />

          {/* Módulo Internamiento: hospitalización + cirugía unificadas */}
          <Route path="/internamiento" element={protegida(PERMISOS.CLINICO_VER, <Internamientos />)} />
          <Route
            path="/internamiento/:pacienteId/:expedienteId"
            element={protegida(PERMISOS.CLINICO_VER, <InternamientoDetalle />)}
          />
          {/* Rutas anteriores: se conservan como redirección para no romper
              enlaces guardados ni marcadores del equipo */}
          <Route path="/hospitalizaciones" element={<Navigate to="/internamiento" replace />} />
          <Route path="/cirugias" element={<Navigate to="/internamiento" replace />} />
          <Route
            path="/hospitalizacion/:pacienteId/:expedienteId"
            element={<RedirigirAInternamiento tab="hospitalizacion" />}
          />
          <Route
            path="/cirugia/:pacienteId/:expedienteId"
            element={<RedirigirAInternamiento tab="cirugia" />}
          />

          <Route path="/tratamiento/:hospitalizacionId" element={protegida(PERMISOS.TRATAMIENTO_EDITAR, <HojaTratamiento />)} />
          <Route path="/expediente/:pacienteId" element={protegida(PERMISOS.CLINICO_VER, <Expediente />)} />
          <Route path="/consulta/:pacienteId/:expedienteId" element={protegida(PERMISOS.CLINICO_EDITAR, <Consulta />)} />
          <Route path="/vacunas/:pacienteId" element={protegida(PERMISOS.VACUNAS_VER, <Vacunas />)} />
          <Route path="/recibo/:pacienteId/:expedienteId" element={protegida(PERMISOS.FACTURACION, <Recibo />)} />

          {/* Catch-all: ruta no encontrada */}
          <Route path="*" element={<PageLayout><NotFound /></PageLayout>} />
        </Routes>
        </Suspense>
      </main>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Router raíz — Separa rutas públicas de rutas protegidas
// ─────────────────────────────────────────────────────────────
function AppRouter() {
  return (
    <Routes>
      {/* Ruta pública: Login */}
      <Route
        path="/login"
        element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        }
      />

      {/* Ruta pública: Registro de clínica */}
      <Route
        path="/registro"
        element={
          <PublicRoute>
            <RegistroClinica />
          </PublicRoute>
        }
      />

      {/* Carnet de vacunación público: accesible sin sesión */}
      <Route
        path="/carnet/:token"
        element={
          <Suspense fallback={<PageLoader />}>
            <CarnetPublico />
          </Suspense>
        }
      />

      {/* Olvidé mi contraseña: pedir el enlace y usarlo */}
      <Route path="/recuperar" element={<PublicRoute><RecuperarPassword /></PublicRoute>} />
      <Route path="/restablecer" element={<RestablecerPassword />} />

      {/* Términos y aviso de privacidad: públicos, con o sin sesión */}
      <Route path="/terminos" element={<Suspense fallback={<PageLoader />}><Terminos /></Suspense>} />
      <Route path="/privacidad" element={<Suspense fallback={<PageLoader />}><Privacidad /></Suspense>} />

      {/* Todas las demás rutas requieren autenticación */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

// ─────────────────────────────────────────────────────────────
// App — Raíz de la aplicación con todos los providers
// Orden de providers (de afuera hacia adentro):
//   ErrorBoundary → SelectedAnimalProvider → ThemeProvider →
//   ToastProvider → ConfirmProvider → AuthProvider → BrowserRouter
// (ToastProvider va por encima de AuthProvider para que la sesión
//  expirada pueda emitir un toast.)
// ─────────────────────────────────────────────────────────────
function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SelectedAnimalProvider>
          <ThemeProvider>
            <ToastProvider>
              <ConfirmProvider>
                <AuthProvider>
                  <BrowserRouter>
                    <AppRouter />
                  </BrowserRouter>
                </AuthProvider>
              </ConfirmProvider>
            </ToastProvider>
          </ThemeProvider>
        </SelectedAnimalProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
