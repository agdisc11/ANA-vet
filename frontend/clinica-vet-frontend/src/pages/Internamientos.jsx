import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader, SearchInput, DataTable, Pagination } from '../components/ui';
import { useClientTable } from '../hooks/useClientTable';
import { useInternamientos, useCambiarEstadoInternamiento } from '../hooks/useInternamientos';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PERMISOS } from '../auth/permisos';
import { mensajeError } from '../lib/queryClient';
import {
  ESTADO_CONFIG, TRANSICIONES, ACCION_LABEL, TIPO_CONFIG,
  EMOJI_ESPECIE, fmtFecha,
} from '../components/internamiento/constantes';

// ─────────────────────────────────────────────────────────────
// Internamiento — hospitalización y cirugía en un SOLO tablero.
//
// Antes eran dos módulos gemelos ("Hospitalizaciones" y "Cirugías") con
// listados casi idénticos, y ninguno decía en qué punto va el animal.
// Para la clínica es un mismo episodio: aquí se ve junto y filtrado por
// estado (programado / en proceso / recuperación / alta).
// ─────────────────────────────────────────────────────────────

function EstadoBadge({ estado }) {
  const cfg = ESTADO_CONFIG[estado] || ESTADO_CONFIG.en_proceso;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${cfg.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.punto}`} />
      {cfg.label}
    </span>
  );
}

export default function Internamientos() {
  const navigate = useNavigate();
  const toast = useToast();
  const { puede } = useAuth();
  const [filtroEstado, setFiltroEstado] = useState('');
  // Menú de acciones abierto, identificado por `${tipo}-${id}`
  const [menuAbierto, setMenuAbierto] = useState(null);

  const { data, isLoading } = useInternamientos(filtroEstado || null);
  const cambiarEstado = useCambiarEstadoInternamiento();

  const episodios = useMemo(() => data?.episodios ?? [], [data]);
  const conteos = data?.conteos ?? {};
  const total = Object.values(conteos).reduce((a, b) => a + b, 0);
  const puedeEditarEstado = puede(PERMISOS.INTERNAMIENTO_ESTADO);

  const { query, setQuery, page, setPage, totalPages, filtered, pageItems } = useClientTable(
    episodios,
    { searchKeys: ['paciente_nombre', 'tutor_nombre', 'tutor_apellidos', 'titulo', 'empleados_nombres'] }
  );

  const aplicarEstado = async (episodio, estado) => {
    setMenuAbierto(null);
    try {
      await cambiarEstado.mutateAsync({ tipo: episodio.tipo, id: episodio.id, estado });
      toast.success(`${episodio.paciente_nombre} → ${ESTADO_CONFIG[estado].label}`);
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo cambiar el estado'));
    }
  };

  const columns = [
    {
      header: 'Paciente',
      className: 'font-semibold text-slate-800 dark:text-slate-200',
      cell: (e) => (
        <span className="flex items-center gap-2">
          <span className="text-base">{EMOJI_ESPECIE[e.paciente_especie] || '🐾'}</span>
          <span className="min-w-0">
            <span className="block truncate">{e.paciente_nombre}</span>
            <span className="block truncate text-xs font-normal text-slate-400 dark:text-slate-500">
              {`${e.tutor_nombre || ''} ${e.tutor_apellidos || ''}`.trim() || 'Sin tutor'}
            </span>
          </span>
        </span>
      ),
    },
    {
      header: 'Tipo',
      cell: (e) => {
        const cfg = TIPO_CONFIG[e.tipo] || TIPO_CONFIG.hospitalizacion;
        return (
          <span className="block min-w-0">
            <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${cfg.badge}`}>
              {cfg.icono} {cfg.corto}
            </span>
            <span className="mt-0.5 block max-w-[200px] truncate text-xs text-slate-500 dark:text-slate-400" title={e.titulo}>
              {e.titulo}
            </span>
          </span>
        );
      },
    },
    { header: 'Estado', cell: (e) => <EstadoBadge estado={e.estado} /> },
    {
      header: 'Ingreso',
      className: 'text-slate-500 dark:text-slate-400 whitespace-nowrap',
      cell: (e) => fmtFecha(e.fecha_inicio),
    },
    {
      header: 'Alta',
      className: 'text-slate-500 dark:text-slate-400 whitespace-nowrap',
      cell: (e) => (e.fecha_alta ? fmtFecha(e.fecha_alta) : <span className="text-slate-300 dark:text-slate-600">—</span>),
    },
    {
      header: 'Personal médico',
      cell: (e) => (e.empleados_nombres
        ? <span className="inline-block max-w-[170px] truncate align-bottom text-xs text-slate-600 dark:text-slate-300" title={e.empleados_nombres}>{e.empleados_nombres}</span>
        : <span className="text-xs text-slate-400 dark:text-slate-500">Sin asignar</span>),
    },
    {
      header: '',
      stopPropagation: true,
      align: 'right',
      cell: (e) => {
        const clave = `${e.tipo}-${e.id}`;
        const transiciones = TRANSICIONES[e.estado] || [];
        return (
          <span className="relative inline-flex items-center gap-2">
            {puedeEditarEstado && transiciones.length > 0 && (
              <>
                <button
                  onClick={() => setMenuAbierto(menuAbierto === clave ? null : clave)}
                  disabled={cambiarEstado.isPending}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-violet-300 hover:text-violet-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:border-violet-700"
                >
                  Estado ▾
                </button>
                {menuAbierto === clave && (
                  <>
                    {/* Capa para cerrar al hacer clic fuera */}
                    <span className="fixed inset-0 z-10" onClick={() => setMenuAbierto(null)} />
                    <span className="card absolute right-0 top-full z-20 mt-1 flex w-52 flex-col gap-1 p-1.5 shadow-lg">
                      {transiciones.map((destino) => (
                        <button
                          key={destino}
                          onClick={() => aplicarEstado(e, destino)}
                          className={`rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${ESTADO_CONFIG[destino].boton}`}
                        >
                          {ACCION_LABEL[destino]}
                        </button>
                      ))}
                    </span>
                  </>
                )}
              </>
            )}
            <button
              onClick={() => navigate(`/internamiento/${e.paciente_id}/${e.expediente_id}`)}
              className="text-xs font-semibold text-violet-600 hover:underline dark:text-violet-400"
            >
              Abrir →
            </button>
          </span>
        );
      },
    },
  ];

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Internamiento"
        subtitle="Hospitalizaciones y cirugías en un solo tablero"
        action={
          <button onClick={() => navigate('/pacientes')} className="btn-secondary">
            Ver pacientes
          </button>
        }
      />

      {/* Chips de estado: responden justo a "según el estado del animal se
          debe marcar si tiene programado algo, si está en proceso o
          recuperación" */}
      <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setFiltroEstado('')}
          className={`flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
            filtroEstado === ''
              ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900'
              : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
          }`}
        >
          Todos ({total})
        </button>
        {Object.entries(ESTADO_CONFIG).map(([estado, cfg]) => (
          <button
            key={estado}
            onClick={() => setFiltroEstado(filtroEstado === estado ? '' : estado)}
            title={cfg.descripcion}
            className={`flex-shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${cfg.chip} ${
              filtroEstado === estado ? 'ring-2 ring-slate-400 ring-offset-1 dark:ring-offset-slate-950' : 'opacity-80 hover:opacity-100'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${cfg.punto}`} />
            {cfg.label} ({conteos[estado] || 0})
          </button>
        ))}
      </div>

      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder="Buscar por paciente, tutor, procedimiento o personal..."
        className="mb-4"
      />

      <DataTable
        columns={columns}
        data={pageItems}
        loading={isLoading}
        // El id solo es único DENTRO de su tabla: la hospitalización 1 y
        // la cirugía 1 son filas distintas. Sin componer la clave con el
        // tipo, React las trata como la misma y duplica u omite filas.
        rowKey={(e) => `${e.tipo}-${e.id}`}
        empty={{
          title: filtroEstado
            ? `Sin internamientos en estado "${ESTADO_CONFIG[filtroEstado].label}"`
            : 'Sin internamientos registrados',
          hint: query
            ? 'Intenta con otra búsqueda'
            : 'Las hospitalizaciones y cirugías se registran desde el expediente del paciente',
        }}
      />

      <Pagination page={page} totalPages={totalPages} onChange={setPage} totalItems={filtered.length} />
    </div>
  );
}
