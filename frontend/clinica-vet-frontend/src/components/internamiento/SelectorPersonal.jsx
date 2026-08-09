/**
 * Selección múltiple del personal médico asignado (relación N:M).
 *
 * Hospitalización y cirugía pintaban esta misma rejilla de checkboxes
 * duplicada, cambiando solo el color del acento. Aquí vive una vez.
 *
 * @param {object[]} empleados
 * @param {string[]} seleccionados  ids como STRING (así los guarda el form)
 * @param {(id:number)=>void} onToggle
 * @param {boolean} cargando
 * @param {'amber'|'red'} acento
 */

const ACENTO = {
  amber: {
    contador: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    activo: 'border-amber-400 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-500',
    inactivo: 'border-slate-200 dark:border-slate-700 hover:border-amber-300 dark:hover:border-amber-600 hover:bg-amber-50/50 dark:hover:bg-amber-900/10',
    caja: 'bg-amber-500 border-amber-500',
  },
  red: {
    contador: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
    activo: 'border-red-400 bg-red-50 dark:bg-red-900/20 dark:border-red-500',
    inactivo: 'border-slate-200 dark:border-slate-700 hover:border-red-300 dark:hover:border-red-600 hover:bg-red-50/50 dark:hover:bg-red-900/10',
    caja: 'bg-red-500 border-red-500',
  },
};

export default function SelectorPersonal({
  label = 'Personal médico',
  empleados = [],
  seleccionados = [],
  onToggle,
  cargando = false,
  acento = 'amber',
}) {
  const c = ACENTO[acento] || ACENTO.amber;

  return (
    <div className="mb-5">
      <label className="input-label mb-2 block">
        {label}
        {seleccionados.length > 0 && (
          <span className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${c.contador}`}>
            {seleccionados.length} seleccionado{seleccionados.length !== 1 ? 's' : ''}
          </span>
        )}
      </label>

      {cargando ? (
        <p className="py-2 text-sm text-slate-400">Cargando personal…</p>
      ) : empleados.length === 0 ? (
        <p className="text-sm italic text-slate-400 dark:text-slate-500">
          No hay empleados registrados en esta clínica.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {empleados.map((emp) => {
            const activo = seleccionados.includes(String(emp.id));
            return (
              <label
                key={emp.id}
                className={`flex cursor-pointer select-none items-center gap-3 rounded-lg border p-3 transition-all ${activo ? c.activo : c.inactivo}`}
              >
                <input type="checkbox" className="sr-only" checked={activo} onChange={() => onToggle(emp.id)} />
                <div className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border-2 transition-colors ${activo ? c.caja : 'border-slate-300 dark:border-slate-600'}`}>
                  {activo && (
                    <svg className="h-3 w-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                    {emp.nombre} {emp.apellidos}
                  </p>
                  {emp.rol_nombre && (
                    <p className="truncate text-xs text-slate-400 dark:text-slate-500">{emp.rol_nombre}</p>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
