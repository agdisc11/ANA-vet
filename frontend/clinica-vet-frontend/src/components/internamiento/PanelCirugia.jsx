import { useState } from 'react';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAuth } from '../../context/AuthContext';
import { PERMISOS } from '../../auth/permisos';
import { FormPanel, FormField } from '../ui';
import { useCirugiasPorExpediente, useCrearCirugia, useCrearAnestesia } from '../../hooks/useClinico';
import { useEmpleados } from '../../hooks/useAdmin';
import { mensajeError } from '../../lib/queryClient';
import SelectorPersonal from './SelectorPersonal';
import { ESTADO_CONFIG, OPCIONES_ESTADO, ESTADOS } from './constantes';

// Antes vivía en pages/Cirugia.jsx. Ahora es una pestaña del módulo
// Internamiento, que junta hospitalización y cirugía.

const FORM_EMPTY = {
  fecha: '', procedimiento: '', plan_quirurgico: '', notas: '', consentimiento: '',
  protocolo: '', farmacos: '', dosis: '', observaciones_anestesia: '',
  estado: ESTADOS.PROGRAMADO, fecha_alta: '',
  empleados_ids: [],
};

const CAMPOS_CX = [
  { key: 'procedimiento', label: 'Procedimiento' },
  { key: 'plan_quirurgico', label: 'Plan quirúrgico' },
  { key: 'notas', label: 'Notas' },
  { key: 'consentimiento', label: 'Consentimiento' },
];

const CAMPOS_ANEST = [
  { key: 'protocolo', label: 'Protocolo' },
  { key: 'farmacos', label: 'Fármacos' },
  { key: 'dosis', label: 'Dosis' },
  { key: 'observaciones_anestesia', label: 'Observaciones' },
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

export default function PanelCirugia({ expedienteId }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { puede } = useAuth();

  const puedeEditar = puede(PERMISOS.CLINICO_EDITAR);

  const { data: cirugias = [] } = useCirugiasPorExpediente(expedienteId);
  // Ver arriba (PanelHospitalizacion): el listado del equipo es de quien registra
  const { data: empleados = [], isLoading: cargandoEmpleados } = useEmpleados(puedeEditar);
  const crearCirugia = useCrearCirugia();
  const crearAnestesia = useCrearAnestesia();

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
      title: '¿Guardar cirugía?',
      message: 'Confirma que los datos son correctos.',
      confirmText: 'Sí, guardar',
      tone: 'warning',
    });
    if (!ok) return;
    try {
      const res = await crearCirugia.mutateAsync({
        expediente_id: expedienteId,
        fecha: form.fecha,
        procedimiento: form.procedimiento,
        plan_quirurgico: form.plan_quirurgico,
        notas: form.notas,
        consentimiento: form.consentimiento,
        estado: form.estado,
        fecha_alta: form.fecha_alta,
        empleados_ids: form.empleados_ids.map(Number),
      });
      await crearAnestesia.mutateAsync({
        cirugia_id: res.id,
        protocolo: form.protocolo,
        farmacos: form.farmacos,
        dosis: form.dosis,
        observaciones: form.observaciones_anestesia,
      });
      setForm(FORM_EMPTY);
      setMostrarForm(false);
      toast.success('Cirugía guardada correctamente.');
    } catch (e) {
      toast.error(mensajeError(e, 'Error al guardar. Intenta de nuevo.'));
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {cirugias.length} procedimiento{cirugias.length !== 1 ? 's' : ''} registrado{cirugias.length !== 1 ? 's' : ''}
        </p>
        {puedeEditar && (
          <button
            onClick={() => { setMostrarForm(!mostrarForm); setForm(FORM_EMPTY); }}
            className="btn-primary"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Nueva cirugía
          </button>
        )}
      </div>

      <FormPanel
        open={mostrarForm}
        onClose={() => setMostrarForm(false)}
        title="Registrar cirugía"
        footer={
          <>
            <button
              onClick={guardar}
              disabled={crearCirugia.isPending || crearAnestesia.isPending}
              className="btn-success disabled:opacity-50"
            >
              Guardar cirugía
            </button>
            <button onClick={() => setMostrarForm(false)} className="btn-secondary">Cancelar</button>
          </>
        }
      >
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Una cirugía casi siempre se captura ANTES de realizarse: por
              eso el estado arranca en "programado". */}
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
          <FormField label="Fecha *" type="date" value={form.fecha} onChange={(v) => setForm({ ...form, fecha: v })} />
          <FormField label="Fin de recuperación" type="date" value={form.fecha_alta} onChange={(v) => setForm({ ...form, fecha_alta: v })} />
        </div>

        <SelectorPersonal
          label="Personal médico participante"
          empleados={empleados}
          seleccionados={form.empleados_ids}
          onToggle={toggleEmpleado}
          cargando={cargandoEmpleados}
          acento="red"
        />

        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Datos de la cirugía</p>
        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {CAMPOS_CX.map((f) => (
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

        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Protocolo anestésico</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {CAMPOS_ANEST.map((f) => (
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
        {cirugias.map((c) => {
          const cfgEstado = ESTADO_CONFIG[c.estado] || ESTADO_CONFIG.programado;
          return (
            <div key={c.id} className="card p-5">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${cfgEstado.chip}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${cfgEstado.punto}`} />
                  {cfgEstado.label}
                </span>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {new Date(c.fecha).toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
                {c.fecha_alta && (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Fin de recuperación: {new Date(c.fecha_alta).toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>
                )}
                {c.procedimiento && <span className="badge-red ml-auto">{c.procedimiento}</span>}
              </div>

              {c.empleados_nombres && (
                <div className="mb-3 flex items-start gap-2">
                  <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold">Personal:</span> {c.empleados_nombres}
                  </p>
                </div>
              )}

              <div className="divide-y divide-slate-50 dark:divide-slate-800">
                {CAMPOS_CX.filter((f) => f.key !== 'procedimiento').map((f) => (
                  <Field key={f.key} label={f.label} value={c[f.key]} />
                ))}
              </div>

              {(c.protocolo || c.farmacos || c.dosis || c.observaciones) && (
                <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
                    Protocolo anestésico
                  </p>
                  <div className="divide-y divide-slate-50 dark:divide-slate-800">
                    <Field label="Protocolo" value={c.protocolo} />
                    <Field label="Fármacos" value={c.farmacos} />
                    <Field label="Dosis" value={c.dosis} />
                    <Field label="Observaciones" value={c.observaciones} />
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {cirugias.length === 0 && (
          <div className="card p-10 text-center">
            <svg className="mx-auto mb-3 h-12 w-12 text-slate-300 dark:text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
            </svg>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Sin cirugías registradas</p>
          </div>
        )}
      </div>
    </div>
  );
}
