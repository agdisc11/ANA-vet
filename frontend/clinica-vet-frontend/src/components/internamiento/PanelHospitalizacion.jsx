import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAuth } from '../../context/AuthContext';
import { PERMISOS } from '../../auth/permisos';
import { FormPanel, FormField } from '../ui';
import { useHospitalizacionesPorExpediente, useCrearHospitalizacion } from '../../hooks/useClinico';
import { useEmpleados } from '../../hooks/useAdmin';
import { mensajeError } from '../../lib/queryClient';
import SelectorPersonal from './SelectorPersonal';
import { ESTADO_CONFIG, OPCIONES_ESTADO, ESTADOS } from './constantes';

// Antes vivía en pages/Hospitalizacion.jsx. Ahora es una pestaña del
// módulo Internamiento, que junta hospitalización y cirugía.

const FORM_EMPTY = {
  fecha_ingreso: '', historia_clinica: '', abordaje_hospitalario: '',
  tratamiento_intrahospitalario: '', abordaje_diagnostico: '',
  fecha_alta: '', tipo_alta: '', acta_responsiva: '',
  estado: ESTADOS.EN_PROCESO,
  empleados_ids: [],
};

const CAMPOS = [
  { key: 'historia_clinica', label: 'Historia clínica' },
  { key: 'abordaje_hospitalario', label: 'Abordaje hospitalario' },
  { key: 'tratamiento_intrahospitalario', label: 'Tratamiento intrahospitalario' },
  { key: 'abordaje_diagnostico', label: 'Abordaje diagnóstico' },
  { key: 'acta_responsiva', label: 'Acta responsiva' },
];

function Field({ label, value }) {
  if (!value) return null;
  return (
    <div className="border-b border-slate-50 py-2 last:border-0 dark:border-slate-800">
      <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
      <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{value}</p>
    </div>
  );
}

export default function PanelHospitalizacion({ pacienteId, expedienteId }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { puede } = useAuth();

  const puedeEditar = puede(PERMISOS.CLINICO_EDITAR);

  const { data: hospitalizaciones = [] } = useHospitalizacionesPorExpediente(expedienteId);
  // Solo quien puede registrar necesita el equipo (y solo a esos les deja
  // el backend leerlo): sin esto, recepción dispararía un 403 por render.
  const { data: empleados = [], isLoading: cargandoEmpleados } = useEmpleados(puedeEditar);
  const crearHospitalizacion = useCrearHospitalizacion();

  const [mostrarForm, setMostrarForm] = useState(false);
  const [form, setForm] = useState(FORM_EMPTY);

  const toggleEmpleado = (id) => {
    const idStr = String(id);
    setForm((prev) => ({
      ...prev,
      empleados_ids: prev.empleados_ids.includes(idStr)
        ? prev.empleados_ids.filter((e) => e !== idStr)
        : [...prev.empleados_ids, idStr],
    }));
  };

  const guardar = async () => {
    const ok = await confirm({
      title: '¿Guardar hospitalización?',
      message: 'Confirma que los datos son correctos.',
      confirmText: 'Sí, guardar',
      tone: 'warning',
    });
    if (!ok) return;
    try {
      await crearHospitalizacion.mutateAsync({
        expediente_id: expedienteId,
        ...form,
        empleados_ids: form.empleados_ids.map(Number),
      });
      setForm(FORM_EMPTY);
      setMostrarForm(false);
      toast.success('Hospitalización guardada correctamente.');
    } catch (e) {
      toast.error(mensajeError(e, 'Error al guardar. Intenta de nuevo.'));
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {hospitalizaciones.length} registro{hospitalizaciones.length !== 1 ? 's' : ''}
        </p>
        {puedeEditar && (
          <button
            onClick={() => { setMostrarForm(!mostrarForm); setForm(FORM_EMPTY); }}
            className="btn-primary"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Nueva hospitalización
          </button>
        )}
      </div>

      <FormPanel
        open={mostrarForm}
        onClose={() => setMostrarForm(false)}
        title="Registrar hospitalización"
        footer={
          <>
            <button onClick={guardar} disabled={crearHospitalizacion.isPending} className="btn-success disabled:opacity-50">
              Guardar hospitalización
            </button>
            <button onClick={() => setMostrarForm(false)} className="btn-secondary">Cancelar</button>
          </>
        }
      >
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Estado del animal: lo que pidió la clínica para saber de un
              vistazo si tiene algo programado, está en proceso o en
              recuperación. */}
          <FormField label="Estado del paciente *">
            <select
              value={form.estado}
              onChange={(e) => setForm({ ...form, estado: e.target.value })}
              className="input"
            >
              {OPCIONES_ESTADO.map((o) => (
                <option key={o.valor} value={o.valor}>{o.label}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Fecha de ingreso" type="date" value={form.fecha_ingreso} onChange={(v) => setForm({ ...form, fecha_ingreso: v })} />
          <FormField label="Fecha de alta" type="date" value={form.fecha_alta} onChange={(v) => setForm({ ...form, fecha_alta: v })} />
          <FormField label="Tipo de alta">
            <select value={form.tipo_alta} onChange={(e) => setForm({ ...form, tipo_alta: e.target.value })} className="input">
              <option value="">Seleccionar</option>
              <option value="Curación">Curación</option>
              <option value="Mejoría">Mejoría</option>
              <option value="Fallecimiento">Fallecimiento</option>
              <option value="Otro">Otro</option>
            </select>
          </FormField>
        </div>

        <SelectorPersonal
          label="Personal médico a cargo"
          empleados={empleados}
          seleccionados={form.empleados_ids}
          onToggle={toggleEmpleado}
          cargando={cargandoEmpleados}
          acento="amber"
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {CAMPOS.map((f) => (
            <FormField key={f.key} label={f.label}>
              <textarea
                rows={3}
                placeholder={f.label}
                value={form[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                className="input resize-none"
              />
            </FormField>
          ))}
        </div>
      </FormPanel>

      <div className="space-y-4">
        {hospitalizaciones.map((h) => {
          const cfgEstado = ESTADO_CONFIG[h.estado] || ESTADO_CONFIG.en_proceso;
          return (
            <div key={h.id} className="card p-5">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${cfgEstado.chip}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${cfgEstado.punto}`} />
                  {cfgEstado.label}
                </span>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Ingreso: {new Date(h.fecha_ingreso).toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
                {h.fecha_alta && (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Alta: {new Date(h.fecha_alta).toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>
                )}
                {h.tipo_alta && (
                  <span className={`ml-auto ${h.tipo_alta === 'Fallecimiento' ? 'badge-red' : h.tipo_alta === 'Curación' ? 'badge-green' : 'badge-blue'}`}>
                    {h.tipo_alta}
                  </span>
                )}
              </div>

              {h.empleados_nombres && (
                <div className="mb-3 flex items-start gap-2">
                  <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold">Personal a cargo:</span> {h.empleados_nombres}
                  </p>
                </div>
              )}

              {puede(PERMISOS.TRATAMIENTO_EDITAR) && (
                <button
                  onClick={() => navigate(`/tratamiento/${h.id}?paciente=${pacienteId}`)}
                  className="mb-3 inline-flex items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-100 dark:bg-violet-900/20 dark:text-violet-300 dark:hover:bg-violet-900/40"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                  </svg>
                  Hoja de tratamiento
                </button>
              )}

              <div className="divide-y divide-slate-50 dark:divide-slate-800">
                {CAMPOS.map((f) => <Field key={f.key} label={f.label} value={h[f.key]} />)}
              </div>
            </div>
          );
        })}

        {hospitalizaciones.length === 0 && (
          <div className="card p-10 text-center">
            <svg className="mx-auto mb-3 h-12 w-12 text-slate-300 dark:text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Sin hospitalizaciones registradas</p>
          </div>
        )}
      </div>
    </div>
  );
}
