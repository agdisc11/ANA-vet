import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelectedAnimal } from '../SelectedAnimalContext';
import { useToast } from '../context/ToastContext';
import { FormPanel } from '../components/ui';
import { usePaciente } from '../hooks/usePacientes';
import { useExpedientes, useCrearExpediente } from '../hooks/useClinico';
import { reportsService } from '../services/reportsService';
import { mensajeError } from '../lib/queryClient';
import { fechaLarga, fechaCorta } from '../lib/formato';
import { useAuth } from '../context/AuthContext';
import { PERMISOS } from '../auth/permisos';
import { useVisitasEstetica } from '../hooks/useEstetica';

const ESTADO_VISITA = {
  recibido: ['badge', 'Recibido'], en_proceso: ['badge-yellow', 'En proceso'], listo: ['badge-blue', 'Listo'],
  entregado: ['badge-green', 'Entregado'], cancelado: ['badge', 'Cancelado'],
};

/**
 * Visitas de estética del paciente. Los hallazgos que anota el estilista
 * (pulgas, heridas, otitis…) se muestran primero: el expediente es donde
 * el veterinario los va a buscar.
 */
function EsteticaDelPaciente({ pacienteId }) {
  const { data: visitas = [], isLoading } = useVisitasEstetica({ paciente_id: pacienteId });
  if (isLoading || visitas.length === 0) return null;
  const conHallazgos = visitas.filter((v) => v.requiere_revision);
  return (
    <section className="mt-10">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Estética</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {visitas.length} {visitas.length === 1 ? 'visita' : 'visitas'}{conHallazgos.length ? `, ${conHallazgos.length} con hallazgos` : ''}
        </p>
      </div>
      <ul className="card divide-y divide-slate-100 dark:divide-slate-800">
        {visitas.slice(0, 8).map((v) => {
          const [clase, texto] = ESTADO_VISITA[v.estado] || ['badge', v.estado];
          return (
            <li key={v.id} className="px-5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{fechaCorta(v.fecha)}</p>
                <span className={clase === 'badge' ? 'badge bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' : clase}>{texto}</span>
              </div>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                {v.servicios_nombres.join(', ')}{v.empleado_nombre ? `, con ${v.empleado_nombre}` : ''}
              </p>
              {v.requiere_revision && (
                <p className="mt-1.5 border-l-[3px] border-red-600 pl-2 text-sm text-red-800 dark:border-red-400 dark:text-red-200">
                  <span className="font-semibold">Hallazgo:</span> {v.hallazgos}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function InfoItem({ label, value }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">{value}</dd>
    </div>
  );
}

export default function Expediente() {
  const { pacienteId } = useParams();
  const navigate = useNavigate();
  const { setSelectedAnimal, selectedAnimalColor } = useSelectedAnimal();
  const { puede } = useAuth();
  const toast = useToast();

  const { data: paciente, isError: errorPaciente, error: errPac } = usePaciente(pacienteId);
  const { data: expedientes = [], isError: errorExp, error: errExp } = useExpedientes(pacienteId);
  const crearExpediente = useCrearExpediente();

  const [mostrarForm, setMostrarForm] = useState(false);
  const [descargandoPDF, setDescargandoPDF] = useState(false);
  const error = errorPaciente ? mensajeError(errPac, 'Error al cargar el paciente')
    : errorExp ? mensajeError(errExp, 'Error al cargar los expedientes') : null;

  // El paciente seleccionado tiñe el sidebar; se limpia al salir.
  useEffect(() => {
    if (paciente) setSelectedAnimal(paciente);
  }, [paciente, setSelectedAnimal]);
  useEffect(() => () => setSelectedAnimal(null), [setSelectedAnimal]);

  const descargarExpedientePDF = async () => {
    setDescargandoPDF(true);
    try {
      await reportsService.descargarExpediente(pacienteId, paciente?.nombre);
      toast.success('Expediente PDF generado');
    } catch {
      toast.error('No se pudo generar el expediente PDF');
    } finally {
      setDescargandoPDF(false);
    }
  };

  const guardar = async () => {
    try {
      await crearExpediente.mutateAsync({ paciente_id: pacienteId });
      setMostrarForm(false);
      toast.success('Expediente creado');
    } catch (err) {
      toast.error(mensajeError(err, 'Error al crear el expediente'));
    }
  };

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <button onClick={() => navigate('/pacientes')} className="back-link">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Volver a pacientes
      </button>

      {paciente && (
        // Ficha del paciente: la franja lateral lleva el color de su especie/raza,
        // el mismo que identifica al animal en el menú mientras se trabaja en él.
        <section className="card mb-8 flex overflow-hidden">
          <span className="w-1.5 flex-shrink-0" style={{ backgroundColor: selectedAnimalColor }} aria-hidden="true" />
          <div className="flex-1 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-[2rem] font-bold leading-none tracking-tight text-slate-900 dark:text-white">{paciente.nombre}</h1>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  {[paciente.especie, paciente.raza, paciente.sexo].filter(Boolean).join(', ')}
                  <span className="mx-2 text-slate-300 dark:text-slate-600">|</span>
                  Tutor: <span className="font-medium text-slate-900 dark:text-slate-200">{paciente.tutor}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => navigate(`/vacunas/${pacienteId}`)} className="btn-secondary py-1.5">Vacunas</button>
                <button onClick={descargarExpedientePDF} disabled={descargandoPDF} className="btn-secondary py-1.5">
                  {descargandoPDF ? 'Generando PDF…' : 'Descargar PDF'}
                </button>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-200 pt-4 dark:border-slate-800 sm:grid-cols-4">
              <InfoItem label="Especie" value={paciente.especie} />
              <InfoItem label="Raza" value={paciente.raza} />
              <InfoItem label="Función zootécnica" value={paciente.funcion_zootecnica} />
              <InfoItem label="Esquemas preventivos" value={paciente.esquemas_preventivos} />
              <InfoItem label="Tatuaje" value={paciente.tatuaje} />
              <InfoItem label="Microchip" value={paciente.microchip} />
            </dl>
          </div>
        </section>
      )}

      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Expedientes clínicos</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{expedientes.length} expediente{expedientes.length !== 1 ? 's' : ''}</p>
        </div>
        <button onClick={() => setMostrarForm(!mostrarForm)} className="btn-primary">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Nuevo expediente
        </button>
      </div>

      <FormPanel
        open={mostrarForm}
        onClose={() => setMostrarForm(false)}
        title="Nuevo expediente"
        footer={
          <>
            <button onClick={guardar} disabled={crearExpediente.isPending} className="btn-success disabled:opacity-50">
              {crearExpediente.isPending ? 'Creando…' : 'Crear expediente'}
            </button>
            <button onClick={() => setMostrarForm(false)} className="btn-secondary">Cancelar</button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Se generará un número de expediente automáticamente. Las consultas, hospitalizaciones y cirugías se registran desde sus secciones.
        </p>
      </FormPanel>

      <div className="space-y-3">
        {expedientes.map((e) => (
          <div key={e.id} className="card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">Expediente {e.id}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">Abierto el {fechaLarga(e.fecha_apertura)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => navigate(`/consulta/${pacienteId}/${e.id}`)} className="btn-secondary py-1.5">
                Consultas
              </button>
              {/* Hospitalización y cirugía viven juntas: un solo destino */}
              <button onClick={() => navigate(`/internamiento/${pacienteId}/${e.id}`)} className="btn-secondary py-1.5">
                Internamiento
              </button>
              <button onClick={() => navigate(`/recibo/${pacienteId}/${e.id}`)} className="btn-secondary py-1.5">
                Recibo
              </button>
            </div>
          </div>
        ))}

        {expedientes.length === 0 && (
          <div className="card p-10 text-center">
            <svg className="w-12 h-12 mx-auto mb-3 text-slate-300 dark:text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Sin expedientes clínicos</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Crea el primer expediente para este paciente</p>
          </div>
        )}
      </div>

      {puede(PERMISOS.ESTETICA_VER) && <EsteticaDelPaciente pacienteId={pacienteId} />}
    </div>
  );
}
