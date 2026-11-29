import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/ui';
import { useCitasPorRango, useCambiarEstadoCita, useVeterinarios } from '../hooks/useCitas';
import { useAtender } from '../hooks/useAtender';
import { PERMISOS } from '../auth/permisos';
import { TIPO_CITA_CONFIG } from '../components/agenda/constantes';
import { mensajeError } from '../lib/queryClient';

// ─────────────────────────────────────────────────────────────
// Flujo del día (Fase 3.3)
// Tablero operativo de la jornada sobre los estados de las citas:
//   Por llegar → En sala → Atendidas → (cobrar)
// Se refresca solo cada 30 s para que recepción y consultorio vean
// lo mismo sin recargar.
// ─────────────────────────────────────────────────────────────

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Columnas del tablero: qué estados agrupa y qué acciones ofrece cada tarjeta. */
const COLUMNAS = [
  {
    id: 'por_llegar',
    titulo: 'Por llegar',
    descripcion: 'Programadas y confirmadas',
    estados: ['programada', 'confirmada'],
    acento: 'border-t-slate-400 dark:border-t-slate-500',
    acciones: [
      { estado: 'en_sala', etiqueta: 'Pasar a sala', clase: 'bg-amber-500 hover:bg-amber-600 text-white' },
      { estado: 'no_asistio', etiqueta: 'No asistió', clase: 'bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700' },
    ],
  },
  {
    id: 'en_sala',
    titulo: 'En sala',
    descripcion: 'Esperando o en consulta',
    estados: ['en_sala'],
    acento: 'border-t-amber-500 dark:border-t-amber-500',
    acciones: [
      { estado: 'atendida', etiqueta: 'Marcar atendida', clase: 'bg-emerald-600 hover:bg-emerald-700 text-white' },
    ],
  },
  {
    id: 'atendidas',
    titulo: 'Atendidas',
    descripcion: 'Listas para cobrar',
    estados: ['atendida'],
    acento: 'border-t-emerald-600 dark:border-t-emerald-500',
    acciones: [],
  },
];


function Tarjeta({ cita, acciones, onAvanzar, onCobrar, onAtender, puedeAtender, ocupado }) {
  const cfgTipo = TIPO_CITA_CONFIG[cita.tipo] || TIPO_CITA_CONFIG.consulta;

  return (
    <div className="card p-3">
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="min-w-0">
          <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
            {cita.paciente_nombre}
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 truncate">{cita.tutor_nombre || 'Sin tutor'}</p>
        </div>
        <span className="flex-shrink-0 text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
          {String(cita.hora_inicio).slice(0, 5)}
        </span>
      </div>

      {/* El tipo dice de un vistazo a qué viene el animal */}
      <span className="mb-2 inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
        {cfgTipo.label}
      </span>

      {cita.motivo && (
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-2 line-clamp-2">{cita.motivo}</p>
      )}

      {cita.empleado_nombre && (
        <p className="text-[11px] text-slate-400 dark:text-slate-500 mb-2 truncate">{cita.empleado_nombre}</p>
      )}

      <div className="flex flex-wrap gap-1.5">
        {acciones.map((a) => (
          <button
            key={a.estado}
            onClick={() => onAvanzar(cita, a.estado)}
            disabled={ocupado}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors disabled:opacity-50 ${a.clase}`}
          >
            {a.etiqueta}
          </button>
        ))}
        {puedeAtender && (
          <button
            onClick={() => onAtender(cita)}
            className="btn-primary !px-2.5 !py-1 !text-xs"
          >
            Atender
          </button>
        )}
        <button
          onClick={() => onCobrar(cita)}
          className="px-2.5 py-1 rounded-md text-xs font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 dark:text-violet-300 dark:bg-violet-900/30 dark:hover:bg-violet-900/50 transition-colors"
        >
          {acciones.length === 0 ? 'Cobrar' : 'Expediente'}
        </button>
      </div>
    </div>
  );
}

export default function FlujoDelDia() {
  const navigate = useNavigate();
  const toast = useToast();
  const { puede } = useAuth();
  const { atender } = useAtender();
  const hoy = useMemo(() => hoyISO(), []);
  const [filtroVet, setFiltroVet] = useState('');

  const { data: citas = [], isLoading } = useCitasPorRango(
    { desde: hoy, hasta: hoy, empleadoId: filtroVet || null },
    { refetchInterval: 30_000 } // tablero vivo
  );
  const { data: veterinarios = [] } = useVeterinarios();
  const cambiarEstado = useCambiarEstadoCita();

  const porColumna = useMemo(() => {
    const mapa = {};
    for (const col of COLUMNAS) {
      mapa[col.id] = citas
        .filter((c) => col.estados.includes(c.estado))
        .sort((a, b) => String(a.hora_inicio).localeCompare(String(b.hora_inicio)));
    }
    return mapa;
  }, [citas]);

  const avanzar = async (cita, estado) => {
    try {
      await cambiarEstado.mutateAsync({ id: cita.id, estado });
      const textos = { en_sala: 'pasó a sala', atendida: 'fue atendida', no_asistio: 'marcada como no asistió' };
      toast.success(`${cita.paciente_nombre} ${textos[estado] || 'actualizada'}`);
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo actualizar la cita'));
    }
  };

  const totalActivas = citas.filter((c) => c.estado !== 'cancelada' && c.estado !== 'no_asistio').length;
  const atendidas = porColumna.atendidas?.length ?? 0;

  return (
    <div>
      <PageHeader
        title="Flujo del día"
        subtitle={`${new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })} · ${totalActivas} cita${totalActivas !== 1 ? 's' : ''} · ${atendidas} atendida${atendidas !== 1 ? 's' : ''}`}
        action={
          <div className="flex items-center gap-2">
            <select value={filtroVet} onChange={(e) => setFiltroVet(e.target.value)} className="input py-2 w-auto">
              <option value="">Todo el equipo</option>
              {veterinarios.map((v) => (
                <option key={v.id} value={v.id}>{v.nombre} {v.apellidos}</option>
              ))}
            </select>
            <button onClick={() => navigate('/agenda')} className="btn-secondary">Ver agenda</button>
          </div>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {COLUMNAS.map((c) => (
            <div key={c.id} className="card p-4 animate-pulse h-64" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {COLUMNAS.map((col) => {
            const items = porColumna[col.id] || [];
            return (
              <section key={col.id} className={`min-h-[16rem] rounded-xl border border-slate-200 border-t-[3px] bg-slate-100/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/60 ${col.acento}`}>
                <header className="flex items-baseline justify-between px-1.5 pb-2.5 pt-1">
                  <div>
                    <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">{col.titulo}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{col.descripcion}</p>
                  </div>
                  <span className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">{items.length}</span>
                </header>

                <div className="space-y-2.5">
                  {items.map((cita) => (
                    <Tarjeta
                      key={cita.id}
                      cita={cita}
                      acciones={col.acciones}
                      ocupado={cambiarEstado.isPending}
                      onAvanzar={avanzar}
                      onAtender={(c) => atender({ pacienteId: c.paciente_id, tipo: c.tipo, citaId: c.id, empleadoId: c.empleado_id, motivo: c.motivo })}
                      puedeAtender={puede(
                        cita.tipo === 'vacunacion' ? PERMISOS.VACUNAS_EDITAR
                          : cita.tipo === 'estetica' ? PERMISOS.ESTETICA_EDITAR : PERMISOS.CLINICO_EDITAR
                      )}
                      onCobrar={(c) => navigate(`/expediente/${c.paciente_id}`)}
                    />
                  ))}

                  {items.length === 0 && (
                    <p className="text-center text-xs text-slate-400 dark:text-slate-600 py-8">
                      {col.id === 'por_llegar' ? 'Nadie por llegar' : col.id === 'en_sala' ? 'Sala vacía' : 'Aún sin atender'}
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <p className="mt-4 text-xs text-slate-400 dark:text-slate-500 text-center">
        El tablero se actualiza automáticamente cada 30 segundos.
      </p>
    </div>
  );
}
