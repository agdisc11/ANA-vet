import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/ui';
import VisitaFormModal from '../components/estetica/VisitaFormModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PERMISOS } from '../auth/permisos';
import { usePacientes } from '../hooks/usePacientes';
import { useVeterinarios } from '../hooks/useCitas';
import { useVisitasEstetica, useServiciosEstetica, useGuardarVisita, useCambiarEstadoVisita } from '../hooks/useEstetica';
import { aISO, desdeISO, sumarDias } from '../components/agenda/constantes';
import { fechaLarga, dinero } from '../lib/formato';
import { mensajeError } from '../lib/queryClient';

// ─────────────────────────────────────────────────────────────
// Estética — tablero del día para baño, corte y entrega.
//
// Cada animal recorre: Recibido → En proceso → Listo → Entregado.
// El estilista ve aquí su trabajo; recepción recibe y entrega; el
// veterinario consulta los hallazgos desde el expediente.
// ─────────────────────────────────────────────────────────────

const COLUMNAS = [
  { estado: 'recibido', titulo: 'Recibidos', detalle: 'Esperando turno', acento: 'border-t-slate-400 dark:border-t-slate-500' },
  { estado: 'en_proceso', titulo: 'En proceso', detalle: 'Bañando o cortando', acento: 'border-t-amber-500 dark:border-t-amber-500' },
  { estado: 'listo', titulo: 'Listos', detalle: 'Avisar al tutor', acento: 'border-t-teal-600 dark:border-t-teal-500' },
  { estado: 'entregado', titulo: 'Entregados', detalle: 'Ya se fueron a casa', acento: 'border-t-emerald-600 dark:border-t-emerald-500' },
];

const COMPORTAMIENTO = {
  nervioso: ['badge-yellow', 'Nervioso'],
  agresivo: ['badge-red', 'Agresivo'],
};

function Tarjeta({ v, puedeEditar, ocupado, onEstado, onEditar }) {
  const btn = 'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50';
  return (
    <article className="card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900 dark:text-white">{v.paciente_nombre}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {[v.paciente_raza || v.paciente_especie, v.tutor_nombre].filter(Boolean).join(', ')}
          </p>
        </div>
        {v.hora_ingreso && <span className="flex-shrink-0 text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">{v.hora_ingreso}</span>}
      </div>

      <ul className="mt-2 flex flex-wrap gap-1">
        {v.servicios_nombres.map((s) => (
          <li key={s} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">{s}</li>
        ))}
      </ul>

      {(v.empleado_nombre || COMPORTAMIENTO[v.comportamiento] || v.precio != null) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {v.empleado_nombre && <span>{v.empleado_nombre}</span>}
          {COMPORTAMIENTO[v.comportamiento] && <span className={COMPORTAMIENTO[v.comportamiento][0]}>{COMPORTAMIENTO[v.comportamiento][1]}</span>}
          {v.precio != null && <span className="ml-auto font-semibold tabular-nums text-slate-700 dark:text-slate-300">{dinero(v.precio)}</span>}
        </div>
      )}

      {v.indicaciones && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Pidió: {v.indicaciones}</p>}

      {v.requiere_revision && (
        <p className="mt-2 border-l-[3px] border-red-600 pl-2 text-xs text-red-800 dark:border-red-400 dark:text-red-200">
          <span className="font-semibold">Para el veterinario:</span> {v.hallazgos}
        </p>
      )}

      {puedeEditar && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {v.estado === 'recibido' && (
            <button disabled={ocupado} onClick={() => onEstado(v, 'en_proceso')} className={`${btn} bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900`}>Empezar</button>
          )}
          {v.estado === 'en_proceso' && (
            <button disabled={ocupado} onClick={() => onEstado(v, 'listo')} className={`${btn} bg-teal-700 text-white hover:bg-teal-800`}>Marcar listo</button>
          )}
          {v.estado === 'listo' && (
            <>
              {v.enlace_whatsapp && (
                <a href={v.enlace_whatsapp} target="_blank" rel="noopener noreferrer" className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}>Avisar por WhatsApp</a>
              )}
              <button disabled={ocupado} onClick={() => onEstado(v, 'entregado')} className={`${btn} bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900`}>Entregar</button>
            </>
          )}
          {['recibido', 'en_proceso', 'listo'].includes(v.estado) && (
            <button onClick={() => onEditar(v)} className={`${btn} bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300`}>
              {v.estado === 'recibido' ? 'Editar' : 'Anotar'}
            </button>
          )}
          {v.estado === 'listo' && (
            <button disabled={ocupado} onClick={() => onEstado(v, 'en_proceso')} className={`${btn} text-slate-500 hover:text-slate-900 dark:hover:text-white`}>Retocar</button>
          )}
          {v.estado === 'recibido' && (
            <button disabled={ocupado} onClick={() => onEstado(v, 'cancelado')} className={`${btn} text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950`}>Cancelar</button>
          )}
        </div>
      )}
    </article>
  );
}

export default function Estetica() {
  const toast = useToast();
  const { puede } = useAuth();
  const puedeEditar = puede(PERMISOS.ESTETICA_EDITAR);
  const [params, setParams] = useSearchParams();
  const [fecha, setFecha] = useState(() => aISO(new Date()));
  const [modal, setModal] = useState(null); // null | { inicial }

  const { data: visitas = [], isLoading } = useVisitasEstetica({ desde: fecha, hasta: fecha }, { refetchInterval: 30_000 });
  const { data: catalogo = [] } = useServiciosEstetica();
  const { data: pacientes = [] } = usePacientes();
  const { data: personal = [] } = useVeterinarios();
  const guardar = useGuardarVisita();
  const cambiarEstado = useCambiarEstadoVisita();

  // ?nuevo=<pacienteId>&cita=&empleado=&motivo= abre el ingreso ya llenado (desde la agenda)
  useEffect(() => {
    const nuevo = params.get('nuevo');
    if (!nuevo || !puedeEditar) return;
    setModal({
      inicial: {
        paciente_id: Number(nuevo),
        cita_id: params.get('cita') ? Number(params.get('cita')) : null,
        empleado_id: params.get('empleado') ? Number(params.get('empleado')) : null,
        indicaciones: params.get('motivo') || '',
        servicios: [],
      },
    });
    setParams({}, { replace: true });
  }, [params, setParams, puedeEditar]);

  const porEstado = useMemo(() => {
    const g = Object.fromEntries(COLUMNAS.map((c) => [c.estado, []]));
    visitas.forEach((v) => { if (g[v.estado]) g[v.estado].push(v); });
    return g;
  }, [visitas]);
  const canceladas = visitas.filter((v) => v.estado === 'cancelado');
  const enClinica = (porEstado.recibido?.length || 0) + (porEstado.en_proceso?.length || 0) + (porEstado.listo?.length || 0);
  const esHoy = fecha === aISO(new Date());

  const moverDia = (dias) => setFecha(aISO(sumarDias(desdeISO(fecha), dias)));

  const onEstado = async (v, estado) => {
    try {
      await cambiarEstado.mutateAsync({ id: v.id, estado });
      const textos = { en_proceso: 'empezó', listo: 'está listo', entregado: 'fue entregado', cancelado: 'se canceló', recibido: 'se reactivó' };
      toast.success(`${v.paciente_nombre} ${textos[estado] || 'cambió de estado'}`);
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo cambiar el estado'));
    }
  };

  const onGuardar = async (payload) => {
    try {
      await guardar.mutateAsync({ id: modal?.inicial?.id, payload });
      toast.success(modal?.inicial?.id ? 'Visita actualizada' : 'Ingreso registrado');
      if (!modal?.inicial?.id && payload.fecha !== fecha) setFecha(payload.fecha);
      setModal(null);
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo guardar la visita'));
    }
  };

  return (
    <div>
      <PageHeader
        title="Estética"
        subtitle={`${esHoy ? 'Hoy, ' : ''}${fechaLarga(fecha)}: ${enClinica} en la clínica, ${porEstado.entregado?.length || 0} ${(porEstado.entregado?.length || 0) === 1 ? 'entregado' : 'entregados'}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <button onClick={() => moverDia(-1)} aria-label="Día anterior" className="btn-secondary !px-2.5">‹</button>
              <button onClick={() => setFecha(aISO(new Date()))} disabled={esHoy} className="btn-secondary">Hoy</button>
              <button onClick={() => moverDia(1)} aria-label="Día siguiente" className="btn-secondary !px-2.5">›</button>
            </div>
            {puedeEditar && (
              <button onClick={() => setModal({ inicial: null })} className="btn-primary">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m7-7H5" /></svg>
                Registrar ingreso
              </button>
            )}
          </div>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNAS.map((c) => <div key={c.estado} className="h-64 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNAS.map((col) => {
            const items = porEstado[col.estado] || [];
            return (
              <section key={col.estado} className={`min-h-[16rem] rounded-xl border border-slate-200 border-t-[3px] bg-slate-100/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/60 ${col.acento}`}>
                <header className="flex items-baseline justify-between px-1.5 pb-2.5 pt-1">
                  <div>
                    <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">{col.titulo}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{col.detalle}</p>
                  </div>
                  <span className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">{items.length}</span>
                </header>
                <div className="space-y-2.5">
                  {items.map((v) => (
                    <Tarjeta key={v.id} v={v} puedeEditar={puedeEditar} ocupado={cambiarEstado.isPending} onEstado={onEstado} onEditar={(x) => setModal({ inicial: x })} />
                  ))}
                  {items.length === 0 && (
                    <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      {col.estado === 'recibido' ? 'Nadie en espera' : col.estado === 'en_proceso' ? 'Mesa libre' : col.estado === 'listo' ? 'Nada por entregar' : 'Sin entregas aún'}
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {canceladas.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Canceladas ({canceladas.length})</h2>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {canceladas.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                <span className="text-slate-700 dark:text-slate-300">{v.paciente_nombre}, {v.servicios_nombres.join(', ')}</span>
                {puedeEditar && <button onClick={() => onEstado(v, 'recibido')} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Reactivar</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">El tablero se actualiza solo cada 30 segundos.</p>

      <VisitaFormModal
        abierta={Boolean(modal)}
        onCerrar={() => setModal(null)}
        onGuardar={onGuardar}
        guardando={guardar.isPending}
        inicial={modal?.inicial}
        fecha={fecha}
        pacientes={pacientes}
        personal={personal}
        catalogo={catalogo}
      />
    </div>
  );
}
