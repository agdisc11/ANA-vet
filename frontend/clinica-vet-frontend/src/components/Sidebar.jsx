import { Link, useLocation } from 'react-router-dom';
import { useTheme } from '../ThemeContext';
import { useSelectedAnimal } from '../SelectedAnimalContext';
import { useAuth } from '../context/AuthContext';
import { PERMISOS } from '../auth/permisos';
import logoClinica from '../assets/logo_clinica.png';
import NotificacionesBell from './NotificacionesBell';
import { useInstalarApp } from '../hooks/useInstalarApp';

/** Ícono de trazo 1.75 a 16px: un solo estilo para todo el menú. */
const Icono = ({ d }) => (
  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

const I = {
  inicio: 'M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9.5Z',
  agenda: 'M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  flujo: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z',
  tutores: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 14a7 7 0 0 0-7 7h14a7 7 0 0 0-7-7Z',
  pacientes: 'M8.5 8.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm11 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM12 5.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm4 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM12 12c-3 0-5.5 3-5.5 5.5 0 1.7 1.3 2.5 2.8 2.5.9 0 1.7-.4 2.7-.4s1.8.4 2.7.4c1.5 0 2.8-.8 2.8-2.5C17.5 15 15 12 12 12Z',
  consultas: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 7h6m-6 4h4',
  internamiento: 'M3 18V8m0 6h18v4M3 14V11a1 1 0 0 1 1-1h6v4m4-4h5a2 2 0 0 1 2 2v2M7 12h.01',
  vacunas: 'm18 2 4 4m-5-1 3 3m-8.5-1.5 6 6M15 6 6.5 14.5 4 20l5.5-2.5L18 9M9.5 11.5l3 3',
  recordatorios: 'M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-4-5.7V5a2 2 0 1 0-4 0v.3A6 6 0 0 0 6 11v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9',
  reportes: 'M4 20h16M7 16V10m5 6V6m5 10v-4',
  calculadoras: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm1 3h8v3H8zM9 13h.01M12 13h.01M15 13h.01M9 16h.01M12 16h.01M15 16h.01M9 19h.01M12 19h.01M15 19h.01',
  inventario: 'M21 8 12 3 3 8m18 0v8l-9 5m9-13-9 5m0 8-9-5V8m9 13v-8M3 8l9 5',
  estetica: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12',
  plan: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18M7 15h4',
  empleados: 'M17 20h5v-2a3 3 0 0 0-5.4-1.8M17 20H7m10 0v-2c0-.7-.1-1.3-.4-1.9M7 20H2v-2a3 3 0 0 1 5.4-1.8M7 20v-2c0-.7.1-1.3.4-1.9m0 0a5 5 0 0 1 9.2 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
};

// El menú se agrupa por momento del trabajo: lo que pasa hoy, el
// expediente clínico y la gestión de la clínica. Cada entrada declara el
// permiso que la habilita; sin `permiso` es visible para cualquier sesión.
const grupos = [
  {
    titulo: 'Hoy',
    links: [
      { to: '/', label: 'Inicio', icon: I.inicio },
      { to: '/agenda', label: 'Agenda', permiso: PERMISOS.AGENDA_VER, icon: I.agenda },
      { to: '/flujo', label: 'Flujo del día', permiso: PERMISOS.AGENDA_VER, icon: I.flujo },
      { to: '/recordatorios', label: 'Recordatorios', permiso: PERMISOS.AGENDA_VER, icon: I.recordatorios },
    ],
  },
  {
    titulo: 'Clínica',
    links: [
      { to: '/pacientes', label: 'Pacientes', permiso: PERMISOS.PACIENTES_VER, icon: I.pacientes },
      { to: '/tutores', label: 'Tutores', permiso: PERMISOS.TUTORES_VER, icon: I.tutores },
      { to: '/consultas', label: 'Consultas', permiso: PERMISOS.CLINICO_EDITAR, icon: I.consultas },
      // Hospitalización y cirugía son el mismo episodio del animal: un solo módulo.
      { to: '/internamiento', label: 'Internamiento', permiso: PERMISOS.CLINICO_VER, icon: I.internamiento },
      { to: '/estetica', label: 'Estética', permiso: PERMISOS.ESTETICA_VER, icon: I.estetica },
      { to: '/vacunas', label: 'Vacunas', permiso: PERMISOS.VACUNAS_VER, icon: I.vacunas },
      { to: '/calculadora', label: 'Calculadoras', permiso: PERMISOS.CLINICO_EDITAR, icon: I.calculadoras },
    ],
  },
  {
    titulo: 'Gestión',
    links: [
      { to: '/reportes', label: 'Reportes', permiso: PERMISOS.REPORTES_VER, icon: I.reportes },
      { to: '/inventario', label: 'Inventario', permiso: PERMISOS.INVENTARIO_VER, icon: I.inventario },
      { to: '/empleados', label: 'Empleados', soloClinica: true, icon: I.empleados },
      { to: '/suscripcion', label: 'Plan y pagos', soloClinica: true, icon: I.plan },
    ],
  },
];

function NavLink({ to, label, icon, activo }) {
  return (
    <Link
      to={to}
      aria-current={activo ? 'page' : undefined}
      className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-sm transition-colors duration-75 ${
        activo
          ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-white'
          : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
      }`}
    >
      {activo && (
        <span className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r bg-violet-600 dark:bg-violet-300" aria-hidden="true" />
      )}
      <span className={activo ? 'text-violet-700 dark:text-violet-300' : 'text-slate-400 dark:text-slate-500'}>
        <Icono d={icon} />
      </span>
      {label}
    </Link>
  );
}

export default function Sidebar({
  mobileOpen = false,
  onClose = () => {},
  onOpenSearch = () => {},
  onAgendar = null,
}) {
  const { pathname } = useLocation();
  const app = useInstalarApp();
  const { isDark, toggleTheme } = useTheme();
  const { selectedAnimalColor, selectedAnimal } = useSelectedAnimal();
  const { tipo, rol, puede, logout } = useAuth();

  const esActivo = (to) => pathname === to || (to !== '/' && pathname.startsWith(to));

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden animate-fade-in"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 flex-shrink-0 min-h-0 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-transform duration-200 ease-out lg:static lg:z-auto lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Marca */}
        <div className="flex items-center justify-between px-4 pt-4 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src={logoClinica} alt="" className="h-10 w-10 flex-shrink-0 rounded-lg bg-amber-50 object-cover object-top dark:bg-slate-800" />
            <div className="min-w-0">
              <p className="text-[15px] font-bold leading-tight text-slate-900 dark:text-white">Vai-Vet</p>
              {/* El rol explica por qué el menú se ve distinto en cada equipo */}
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{rol || 'Sistema veterinario'}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar menú"
            className="lg:hidden flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-2 px-3">
          {/* Búsqueda global (el atajo Ctrl+K vive en AppShell) */}
          <button
            onClick={onOpenSearch}
            className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-[7px] text-sm text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:border-slate-700"
          >
            <svg className="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <span className="flex-1 text-left">Buscar</span>
            <kbd className="rounded border border-slate-200 bg-white px-1 font-sans text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              Ctrl K
            </kbd>
          </button>

          {/* Agendar desde cualquier pantalla */}
          {onAgendar && puede(PERMISOS.AGENDA_EDITAR) && (
            <button onClick={onAgendar} className="btn-primary w-full py-[7px]">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m7-7H5" />
              </svg>
              Agendar cita
            </button>
          )}

          {/* Paciente en contexto: su color identifica especie/raza */}
          {selectedAnimal && (
            <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-800">
              <span className="h-8 w-1 flex-shrink-0 rounded-full" style={{ backgroundColor: selectedAnimalColor }} aria-hidden="true" />
              <div className="min-w-0 text-xs">
                <p className="truncate font-semibold text-slate-900 dark:text-white">{selectedAnimal.nombre}</p>
                <p className="truncate text-slate-500 dark:text-slate-400">
                  {[selectedAnimal.especie, selectedAnimal.raza].filter(Boolean).join(', ')}
                </p>
              </div>
            </div>
          )}
        </div>

        <nav className="mt-3 flex-1 overflow-y-auto px-3 pb-3" aria-label="Principal">
          {grupos.map((g) => {
            const visibles = g.links.filter((l) => (l.soloClinica ? tipo === 'clinica' : puede(l.permiso)));
            if (visibles.length === 0) return null;
            return (
              <div key={g.titulo} className="mt-3 first:mt-1">
                <p className="px-2.5 pb-1 text-xs font-medium text-slate-400 dark:text-slate-500">{g.titulo}</p>
                <div className="space-y-px">
                  {visibles.map((l) => (
                    <NavLink key={l.to} {...l} activo={esActivo(l.to)} />
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="space-y-px border-t border-slate-200 px-3 py-3 dark:border-slate-800">
          <NotificacionesBell />

          {app.disponible && (
            <button
              onClick={app.instalar}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <span className="text-slate-400 dark:text-slate-500">
                <Icono d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
              </span>
              Instalar app
            </button>
          )}

          <button
            onClick={toggleTheme}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <span className="text-slate-400 dark:text-slate-500">
              <Icono d={isDark
                ? 'M12 3v1m0 16v1m9-9h-1M4 12H3m15.4 6.4-.7-.7M6.3 6.3l-.7-.7m12.8 0-.7.7M6.3 17.7l-.7.7M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'
                : 'M20.4 15.4A9 9 0 0 1 8.6 3.6 9 9 0 1 0 20.4 15.4Z'}
              />
            </span>
            {isDark ? 'Tema claro' : 'Tema oscuro'}
          </button>

          <button
            onClick={logout}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-sm text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950 dark:hover:text-red-300"
          >
            <span className="text-slate-400 dark:text-slate-500">
              <Icono d="M15 16l4-4m0 0-4-4m4 4H9m4 4v1a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h3a3 3 0 0 1 3 3v1" />
            </span>
            Cerrar sesión
          </button>
        </div>
      </aside>
    </>
  );
}
