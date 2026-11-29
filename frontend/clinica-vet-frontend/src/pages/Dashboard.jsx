import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PERMISOS } from '../auth/permisos';
import { useDashboardClinica, useDashboardEmpleado } from '../hooks/useDashboard';
import { fechaCorta } from '../lib/formato';

// ─────────────────────────────────────────────────────────────
// Inicio — dos vistas según la sesión:
//   Clínica:  el mes en números, actividad del personal, cobros e inventario
//   Personal: lo que le toca hoy y accesos a su trabajo
// ─────────────────────────────────────────────────────────────

// Categorías de calculadoras: accesos directos, sin promesas de marketing
const CALCULADORAS = [
  'Anestesia', 'Fluidos', 'Blood Gas', 'Nutrición', 'Farmacia',
  'Scores', 'Toxicología', 'Conversiones', 'Cardiac', 'Hematología',
];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

// ── Helpers de formato seguro ─────────────────────────────────
function safeCurrency(val) {
  const n = Number(val ?? 0);
  return isNaN(n) ? '$0.00' : `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function safeInt(val) {
  const n = Number(val ?? 0);
  return isNaN(n) ? 0 : n;
}
function safeStr(val, fallback = '—') {
  return (val !== null && val !== undefined && String(val).trim() !== '') ? String(val) : fallback;
}
const safeDate = (val) => fechaCorta(val);
const hoyLargo = () => {
  const s = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// ── Piezas compartidas ───────────────────────────────────────

function Saludo({ nombre, detalle }) {
  return (
    <header className="flex flex-col gap-1 border-b border-slate-200 pb-5 dark:border-slate-800">
      <p className="text-sm text-slate-500 dark:text-slate-400">{hoyLargo()}</p>
      <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
        {getGreeting()}, {nombre}
      </h1>
      {detalle && <p className="text-sm text-slate-500 dark:text-slate-400">{detalle}</p>}
    </header>
  );
}

/** Fila de cifras en un solo panel, separadas por líneas. */
function Cifras({ items }) {
  return (
    <dl className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {items.map((it) => (
        <div key={it.label} className="px-5 py-4">
          <dt className="text-sm text-slate-500 dark:text-slate-400">{it.label}</dt>
          <dd className={`mt-1 text-[2rem] font-bold leading-none tracking-tight tabular-nums ${it.tono || 'text-slate-900 dark:text-white'}`}>
            {it.value}
          </dd>
          {it.sub && <dd className="mt-2 text-xs text-slate-500 dark:text-slate-400">{it.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

function Panel({ titulo, detalle, accion, children, className = '' }) {
  return (
    <section className={`card flex flex-col overflow-hidden ${className}`}>
      <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">{titulo}</h2>
          {detalle && <p className="text-xs text-slate-500 dark:text-slate-400">{detalle}</p>}
        </div>
        {accion}
      </div>
      {children}
    </section>
  );
}

function Vacio({ titulo, detalle }) {
  return (
    <div className="px-5 py-8 text-center">
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{titulo}</p>
      {detalle && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{detalle}</p>}
    </div>
  );
}

function ErrorCarga({ children }) {
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
      {children}
    </div>
  );
}

function Esqueleto({ alto = 'h-24', n = 3 }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={`${alto} animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800`} />
      ))}
    </div>
  );
}

const linkPanel = 'whitespace-nowrap text-sm font-medium text-violet-700 underline-offset-2 hover:underline dark:text-violet-300';

// ── Vista: Clínica ───────────────────────────────────────────
function DashboardClinica({ user }) {
  const { data, isLoading: loading, isError, error: errObj } = useDashboardClinica();
  const error = isError ? (errObj?.response?.data?.error || 'No se pudo cargar el resumen. Recarga la página para intentarlo de nuevo.') : null;

  const kpis = data?.kpis ?? {};
  const scorecard = Array.isArray(data?.scorecard_empleados) ? data.scorecard_empleados : [];
  const ingresosRecientes = Array.isArray(data?.ingresos_recientes) ? data.ingresos_recientes : [];
  const alertasInventario = Array.isArray(data?.alertas_inventario) ? data.alertas_inventario : [];
  const totalCobros = ingresosRecientes.reduce((acc, r) => acc + Number(r?.total ?? 0), 0);

  return (
    <div className="space-y-6">
      <Saludo nombre={safeStr(user?.nombre, 'equipo')} />

      {loading ? (
        <Esqueleto />
      ) : error ? (
        <ErrorCarga>{error}</ErrorCarga>
      ) : (
        <>
          <Cifras
            items={[
              { label: 'Ingresos del mes', value: safeCurrency(kpis?.ingresos_mes), sub: 'Recibos cerrados' },
              { label: 'Pacientes', value: safeInt(kpis?.total_pacientes).toLocaleString('es-MX'), sub: 'Registrados en la clínica' },
              { label: 'Consultas hoy', value: safeInt(kpis?.consultas_hoy), sub: new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long' }) },
            ]}
          />

          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-3">
            {/* Actividad del personal: la tabla más consultada, ocupa dos columnas */}
            <Panel
              className="xl:col-span-2"
              titulo="Actividad del personal"
              detalle="Procedimientos registrados por cada persona este mes"
              accion={<Link to="/empleados" className={linkPanel}>Ver personal</Link>}
            >
              {scorecard.length === 0 ? (
                <Vacio titulo="Aún no hay personal registrado" detalle="Da de alta a tu equipo desde Empleados." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="table-head">
                        <th className="px-5 py-2 text-left font-semibold">Nombre</th>
                        <th className="px-3 py-2 text-right font-semibold">Consultas</th>
                        <th className="px-3 py-2 text-right font-semibold">Cirugías</th>
                        <th className="px-3 py-2 text-right font-semibold">Hospitalizaciones</th>
                        <th className="px-5 py-2 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {scorecard.map((emp, idx) => (
                        <tr key={emp?.empleado_id ?? idx}>
                          <td className="whitespace-nowrap px-5 py-2.5">
                            <p className="font-medium text-slate-900 dark:text-slate-100">{safeStr(emp?.empleado_nombre, 'Sin nombre')}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{safeStr(emp?.rol, 'Sin rol')}</p>
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">{safeInt(emp?.total_consultas)}</td>
                          <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">{safeInt(emp?.total_cirugias)}</td>
                          <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">{safeInt(emp?.total_hospitalizaciones)}</td>
                          <td className="px-5 py-2.5 text-right font-semibold text-slate-900 dark:text-white">{safeInt(emp?.total_actividad)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            {/* Inventario: solo se tiñe de rojo cuando hay algo que reponer */}
            <Panel
              titulo="Inventario"
              detalle={alertasInventario.length > 0
                ? `${alertasInventario.length} producto${alertasInventario.length !== 1 ? 's' : ''} por reponer`
                : 'Existencias en niveles normales'}
              accion={<Link to="/inventario" className={linkPanel}>Abrir</Link>}
              className={alertasInventario.length > 0 ? 'border-l-[3px] border-l-red-600' : ''}
            >
              {alertasInventario.length === 0 ? (
                <Vacio titulo="Nada por reponer" />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {alertasInventario.map((item, idx) => (
                    <li key={item?.id ?? idx} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <span className="truncate text-sm text-slate-800 dark:text-slate-200">{safeStr(item?.nombre, 'Producto sin nombre')}</span>
                      <span className={`flex-shrink-0 text-sm font-semibold tabular-nums ${safeInt(item?.stock) <= 2 ? 'text-red-700 dark:text-red-300' : 'text-amber-700 dark:text-amber-300'}`}>
                        {safeInt(item?.stock)} en existencia
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel
              className="xl:col-span-2"
              titulo="Cobros recientes"
              detalle={ingresosRecientes.length > 0 ? `Últimos ${ingresosRecientes.length} recibos cerrados` : null}
            >
              {ingresosRecientes.length === 0 ? (
                <Vacio titulo="Sin cobros todavía" detalle="Cuando cierres un recibo aparecerá aquí." />
              ) : (
                <>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {ingresosRecientes.map((rec, idx) => (
                      <li key={rec?.id ?? idx} className="flex items-center justify-between gap-4 px-5 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{safeStr(rec?.paciente, 'Paciente sin nombre')}</p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {safeDate(rec?.fecha)}, cobró {safeStr(rec?.empleado, 'sin asignar')}
                          </p>
                        </div>
                        <span className="flex-shrink-0 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{safeCurrency(rec?.total)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-950">
                    <span className="text-slate-500 dark:text-slate-400">Suma</span>
                    <span className="font-bold tabular-nums text-slate-900 dark:text-white">{safeCurrency(totalCobros)}</span>
                  </div>
                </>
              )}
            </Panel>

            <Panel titulo="Calculadoras clínicas" accion={<Link to="/calculadora" className={linkPanel}>Abrir</Link>}>
              <ul className="flex flex-wrap gap-1.5 p-4">
                {CALCULADORAS.map((c) => (
                  <li key={c}>
                    <Link
                      to="/calculadora"
                      className="inline-block rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-500"
                    >
                      {c}
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}

// ── Vista: Personal ──────────────────────────────────────────
const ACCESOS = [
  { label: 'Registrar paciente', desc: 'Alta de un animal y su tutor', ruta: '/pacientes?action=new', permiso: PERMISOS.PACIENTES_EDITAR },
  { label: 'Registrar consulta', desc: 'Nota clínica de una consulta', ruta: '/consultas?action=new', permiso: PERMISOS.CLINICO_EDITAR },
  { label: 'Internamiento', desc: 'Hospitalizados y cirugías en curso', ruta: '/internamiento', permiso: PERMISOS.CLINICO_VER },
  { label: 'Agenda', desc: 'Citas del día y de la semana', ruta: '/agenda', permiso: PERMISOS.AGENDA_VER },
  { label: 'Estética', desc: 'Baños, cortes y entregas del día', ruta: '/estetica', permiso: PERMISOS.ESTETICA_VER },
  { label: 'Vacunas', desc: 'Aplicaciones y refuerzos', ruta: '/vacunas', permiso: PERMISOS.VACUNAS_VER },
  { label: 'Calculadoras', desc: 'Dosis, fluidos, anestesia y más', ruta: '/calculadora', permiso: PERMISOS.CLINICO_EDITAR },
];

function DashboardEmpleado({ user }) {
  const { puede } = useAuth();
  const { data, isLoading: loading, isError, error: errObj } = useDashboardEmpleado();
  const error = isError ? (errObj?.response?.data?.error || 'No se pudo cargar tu resumen. Recarga la página para intentarlo de nuevo.') : null;

  const tareas = data?.tareas_hoy ?? {};
  const consultasHoy = safeInt(tareas?.consultas_hoy);
  const cirugiasHoy = safeInt(tareas?.cirugias_hoy);
  const totalTareas = safeInt(tareas?.total_tareas);

  const accesos = ACCESOS.filter((a) => puede(a.permiso));
  const detalle = [user?.rol_nombre, user?.clinica_nombre].filter(Boolean).join(', ');

  return (
    <div className="space-y-6">
      <Saludo nombre={safeStr(user?.nombre, 'equipo')} detalle={detalle || null} />

      {/* Consultas y cirugías solo le dicen algo a quien atiende consultas */}
      {!puede(PERMISOS.CLINICO_EDITAR) ? null : loading ? (
        <Esqueleto />
      ) : error ? (
        <ErrorCarga>{error}</ErrorCarga>
      ) : (
        <Cifras
          items={[
            { label: 'Tus consultas hoy', value: consultasHoy, sub: consultasHoy === 0 ? 'Ninguna asignada' : 'Asignadas a ti' },
            { label: 'Tus cirugías hoy', value: cirugiasHoy, sub: cirugiasHoy === 0 ? 'Ninguna programada' : 'Programadas', tono: cirugiasHoy > 0 ? 'text-red-700 dark:text-red-300' : undefined },
            {
              label: 'Total del día',
              value: totalTareas,
              sub: totalTareas === 0 ? 'Día libre de pendientes' : totalTareas <= 3 ? 'Carga ligera' : 'Día con mucha carga',
            },
          ]}
        />
      )}

      {accesos.length > 0 && (
        <section>
          <h2 className="mb-3 text-[15px] font-semibold text-slate-900 dark:text-white">Ir a</h2>
          {/* Las líneas entre celdas son el ring de cada celda: si la última fila
              queda incompleta, el hueco se ve blanco y no como un bloque gris */}
          <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-3">
            {accesos.map((a) => (
              <li key={a.ruta} className="ring-1 ring-slate-200 dark:ring-slate-800">
                <Link
                  to={a.ruta}
                  className="flex h-full flex-col bg-white px-5 py-4 transition-colors hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{a.label}</span>
                  <span className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{a.desc}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// ── Componente principal ─────────────────────────────────────
export default function Dashboard() {
  const { tipo, user } = useAuth();

  if (tipo === 'clinica') return <DashboardClinica user={user} />;
  if (tipo === 'empleado') return <DashboardEmpleado user={user} />;

  // Fallback (no debería ocurrir si las rutas están protegidas)
  return (
    <div className="flex min-h-64 items-center justify-center text-center">
      <div>
        <p className="font-medium text-slate-700 dark:text-slate-300">No reconocimos tu sesión</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Cierra sesión y vuelve a entrar.</p>
      </div>
    </div>
  );
}
