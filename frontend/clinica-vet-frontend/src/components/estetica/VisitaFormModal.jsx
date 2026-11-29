import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../ui';
import { plegar } from '../../lib/texto';

/**
 * Formulario de una visita de estética: registrar el ingreso o editarla
 * mientras el animal sigue en la clínica (p. ej. anotar hallazgos al
 * terminar el baño).
 */

const COMPORTAMIENTOS = [
  ['', 'Sin dato'],
  ['tranquilo', 'Tranquilo'],
  ['nervioso', 'Nervioso'],
  ['agresivo', 'Agresivo'],
];

const horaActual = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const vacio = (fecha) => ({
  paciente_id: null,
  cita_id: null,
  empleado_id: '',
  fecha,
  hora_ingreso: horaActual(),
  servicios: [],
  indicaciones: '',
  comportamiento: '',
  hallazgos: '',
  notas: '',
  precio: '',
});

export default function VisitaFormModal({
  abierta, onCerrar, onGuardar, guardando, inicial, fecha, pacientes = [], personal = [], catalogo = [],
}) {
  const [form, setForm] = useState(vacio(fecha));
  const [busqueda, setBusqueda] = useState('');

  useEffect(() => {
    if (!abierta) return;
    setForm(inicial
      ? {
        ...vacio(fecha),
        ...inicial,
        empleado_id: inicial.empleado_id ?? '',
        hora_ingreso: inicial.hora_ingreso ?? (inicial.id ? '' : horaActual()),
        indicaciones: inicial.indicaciones ?? '',
        comportamiento: inicial.comportamiento ?? '',
        hallazgos: inicial.hallazgos ?? '',
        notas: inicial.notas ?? '',
        precio: inicial.precio ?? '',
        servicios: inicial.servicios ?? [],
      }
      : vacio(fecha));
    setBusqueda('');
  }, [abierta, inicial, fecha]);

  const editando = Boolean(inicial?.id);
  const set = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  const resultados = useMemo(() => {
    const q = plegar(busqueda);
    const lista = q
      ? pacientes.filter((p) => plegar(`${p.nombre} ${p.tutor || ''} ${p.especie || ''} ${p.raza || ''}`).includes(q))
      : pacientes;
    return lista.slice(0, 6);
  }, [busqueda, pacientes]);

  const paciente = pacientes.find((p) => p.id === form.paciente_id) || null;

  // Estilistas primero; el resto del personal también puede bañar
  const personalOrdenado = useMemo(
    () => [...personal].sort((a, b) => (b.rol_nombre === 'Estilista') - (a.rol_nombre === 'Estilista') || `${a.nombre}`.localeCompare(`${b.nombre}`)),
    [personal]
  );

  const alternarServicio = (clave) =>
    setForm((f) => ({
      ...f,
      servicios: f.servicios.includes(clave) ? f.servicios.filter((s) => s !== clave) : [...f.servicios, clave],
    }));

  const enviar = (e) => {
    e.preventDefault();
    onGuardar({
      paciente_id: form.paciente_id,
      cita_id: form.cita_id ?? null,
      empleado_id: form.empleado_id === '' ? null : Number(form.empleado_id),
      fecha: form.fecha,
      hora_ingreso: form.hora_ingreso || null,
      servicios: form.servicios,
      indicaciones: form.indicaciones,
      comportamiento: form.comportamiento || null,
      hallazgos: form.hallazgos,
      notas: form.notas,
      precio: form.precio === '' ? null : Number(form.precio),
    });
  };

  const listo = form.paciente_id && form.servicios.length > 0 && form.fecha;

  return (
    <Modal
      open={abierta}
      onClose={onCerrar}
      title={editando ? `Visita de ${inicial.paciente_nombre}` : 'Registrar ingreso a estética'}
      maxWidth="max-w-xl"
    >
      <form onSubmit={enviar} className="space-y-5">
        {/* Paciente */}
        <div>
          <label className="input-label">Paciente</label>
          {paciente ? (
            <div className="flex items-center justify-between rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{paciente.nombre}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {[paciente.especie, paciente.raza, paciente.tutor && `Tutor: ${paciente.tutor}`].filter(Boolean).join(', ')}
                </p>
              </div>
              {!editando && (
                <button type="button" onClick={() => setForm((f) => ({ ...f, paciente_id: null }))} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">
                  Cambiar
                </button>
              )}
            </div>
          ) : (
            <div>
              <input
                autoFocus
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Busca por nombre del paciente o del tutor"
                className="input"
              />
              <ul className="mt-1.5 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {resultados.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, paciente_id: p.id }))}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span className="font-medium text-slate-900 dark:text-slate-100">{p.nombre}</span>
                      <span className="truncate text-xs text-slate-500 dark:text-slate-400">{[p.especie, p.raza, p.tutor].filter(Boolean).join(', ')}</span>
                    </button>
                  </li>
                ))}
                {resultados.length === 0 && (
                  <li className="px-3 py-3 text-sm text-slate-500">Sin coincidencias. Registra al paciente primero en Pacientes.</li>
                )}
              </ul>
            </div>
          )}
        </div>

        {/* Servicios */}
        <div>
          <label className="input-label">Servicios</label>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Servicios de estética">
            {catalogo.map((s) => {
              const activo = form.servicios.includes(s.clave);
              return (
                <button
                  key={s.clave}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => alternarServicio(s.clave)}
                  className={`rounded-md border px-2.5 py-1 text-sm transition-colors duration-75 ${
                    activo
                      ? 'border-slate-900 bg-slate-900 font-semibold text-white dark:border-white dark:bg-white dark:text-slate-900'
                      : 'border-slate-300 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {s.nombre}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="input-label" htmlFor="est-fecha">Fecha</label>
            <input id="est-fecha" type="date" value={form.fecha} onChange={set('fecha')} className="input" disabled={editando} />
          </div>
          <div>
            <label className="input-label" htmlFor="est-hora">Hora de ingreso</label>
            <input id="est-hora" type="time" value={form.hora_ingreso} onChange={set('hora_ingreso')} className="input" />
          </div>
          <div>
            <label className="input-label" htmlFor="est-precio">Precio</label>
            <input id="est-precio" type="number" min="0" step="10" value={form.precio} onChange={set('precio')} placeholder="0.00" className="input tabular" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="input-label" htmlFor="est-estilista">Estilista</label>
            <select id="est-estilista" value={form.empleado_id} onChange={set('empleado_id')} className="input">
              <option value="">Sin asignar</option>
              {personalOrdenado.map((e) => <option key={e.id} value={e.id}>{e.nombre} {e.apellidos}{e.rol_nombre ? ` (${e.rol_nombre})` : ''}</option>)}
            </select>
          </div>
          <div>
            <span className="input-label">Comportamiento</span>
            <div className="grid grid-cols-4 rounded-lg border border-slate-300 p-0.5 dark:border-slate-700" role="radiogroup" aria-label="Comportamiento">
              {COMPORTAMIENTOS.map(([valor, etiqueta]) => (
                <button
                  key={valor || 'nada'}
                  type="button"
                  role="radio"
                  aria-checked={form.comportamiento === valor}
                  onClick={() => setForm((f) => ({ ...f, comportamiento: valor }))}
                  className={`rounded-md py-1 text-xs font-medium transition-colors ${
                    form.comportamiento === valor
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {etiqueta}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="input-label" htmlFor="est-ind">Lo que pidió el tutor</label>
          <textarea id="est-ind" rows={2} value={form.indicaciones} onChange={set('indicaciones')} placeholder="Corte corto de verano, sin perfume, dejar las orejas largas…" className="input" />
        </div>

        <div>
          <label className="input-label" htmlFor="est-hall">Hallazgos para el veterinario</label>
          <textarea id="est-hall" rows={2} value={form.hallazgos} onChange={set('hallazgos')} placeholder="Pulgas, garrapatas, heridas, otitis, bultos, uñas encarnadas…" className="input" />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Si escribes algo aquí, la visita queda marcada para revisión y aparece en el expediente del paciente.</p>
        </div>

        <div>
          <label className="input-label" htmlFor="est-notas">Notas internas</label>
          <input id="est-notas" value={form.notas} onChange={set('notas')} className="input" />
        </div>

        <div className="flex gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button type="button" onClick={onCerrar} className="btn-secondary flex-1">Cancelar</button>
          <button type="submit" disabled={!listo || guardando} className="btn-primary flex-1">
            {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar ingreso'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
