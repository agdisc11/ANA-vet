import { useState } from 'react';
import Anestesia from '../components/calculadoras/Anestesia';
import BloodGas from '../components/calculadoras/BloodGas';
import Cardiac from '../components/calculadoras/Cardiac';
import Conversiones from '../components/calculadoras/Conversiones';
import Fluidos from '../components/calculadoras/Fluidos';
import Hematologia from '../components/calculadoras/Hematologia';
import Nutricion from '../components/calculadoras/Nutricion';
import Farmacia from '../components/calculadoras/Farmacia';
import Toxicologia from '../components/calculadoras/Toxicologia';
import Scores from '../components/calculadoras/Scores';

// ─── Definición de categorías del roadmap ────────────────────────────────────
const CATEGORIAS = [
  {
    id: 'anestesia',
    label: 'Anestesia',
    descripcion: 'Flow rates, ASA, agente volátil',
    disponible: true,
    componente: Anestesia,
  },
  {
    id: 'blood-gas',
    label: 'Blood Gas',
    descripcion: 'Acid-base, Anion gap, A-a gradient, Bicarbonate deficit',
    disponible: true,
    componente: BloodGas,
  },
  {
    id: 'cardiac',
    label: 'Cardiac',
    descripcion: 'MAP, Pulse pressure variation',
    disponible: true,
    componente: Cardiac,
  },
  {
    id: 'conversiones',
    label: 'Conversiones',
    descripcion: 'Peso, temperatura, líquidos, presiones, suturas',
    disponible: true,
    componente: Conversiones,
  },
  {
    id: 'fluidos',
    label: 'Fluidos',
    descripcion: 'Fluid rate, CRI, Osmolalidad',
    disponible: true,
    componente: Fluidos,
  },
  {
    id: 'hematologia',
    label: 'Hematología',
    descripcion: 'Transfusión, flebotomía, volumen sanguíneo',
    disponible: true,
    componente: Hematologia,
  },
  {
    id: 'nutricion',
    label: 'Nutrición',
    descripcion: 'RER, peso ideal, cantidad a alimentar, dry matter',
    disponible: true,
    componente: Nutricion,
  },
  {
    id: 'farmacia',
    label: 'Farmacia',
    descripcion: 'BSA, dosis/drug calculator, diluciones',
    disponible: true,
    componente: Farmacia,
  },
  {
    id: 'toxicologia',
    label: 'Toxicología',
    descripcion: 'Evaluación de exposición a toxinas, nivel de riesgo',
    disponible: true,
    componente: Toxicologia,
  },
  {
    id: 'scores',
    label: 'Scores',
    descripcion: 'Pain score, Glasgow, APGAR, SIRS',
    disponible: true,
    componente: Scores,
  },
];


// ─── Portada: lista de categorías con lo que resuelve cada una ────────────────
function PanelBienvenida({ onElegir }) {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
        Calculadoras clínicas
      </h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Escribe el peso del paciente arriba y elige una categoría. El peso se usa en todas las calculadoras.
      </p>
      <ul className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-2">
        {CATEGORIAS.map((cat) => (
          <li key={cat.id}>
            <button
              onClick={() => onElegir(cat.id)}
              className="flex h-full w-full flex-col items-start bg-white px-4 py-3.5 text-left transition-colors hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800"
            >
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{cat.label}</span>
              <span className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{cat.descripcion}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Panel para categorías aún no implementadas ──────────────────────────────
function PanelProximamente({ categoria }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">{categoria.label}</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{categoria.descripcion}</p>
      <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">Esta calculadora todavía no está disponible.</p>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function Calculadora() {
  const [categoriaActiva, setCategoriaActiva] = useState(null);
  const [pesoInput, setPesoInput] = useState('');
  const [unidadPeso, setUnidadPeso] = useState('kg'); // 'kg' | 'lb'

  // Peso siempre en kg para pasarlo a los sub-componentes
  const pesoEnKg =
    pesoInput === ''
      ? null
      : unidadPeso === 'kg'
      ? parseFloat(pesoInput)
      : parseFloat(pesoInput) / 2.20462;

  const pesoKgFinal = pesoEnKg ? parseFloat(pesoEnKg.toFixed(3)) : null;

  const categoriaObj = CATEGORIAS.find((c) => c.id === categoriaActiva);

  function renderPanel() {
    if (!categoriaObj) return <PanelBienvenida onElegir={setCategoriaActiva} />;
    if (!categoriaObj.disponible) return <PanelProximamente categoria={categoriaObj} />;
    const Comp = categoriaObj.componente;
    return <Comp pesoKg={pesoKgFinal} />;
  }

  return (
    // Ocupa todo el espacio disponible del <main> — flex-1 heredado del padre
    <div className="flex h-full overflow-hidden bg-slate-50 dark:bg-slate-950">

      {/* ── Índice de categorías ── */}
      <aside className="hidden w-52 flex-shrink-0 min-h-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:flex">
        <button
          onClick={() => setCategoriaActiva(null)}
          className="px-4 pb-2 pt-4 text-left text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          Todas las calculadoras
        </button>
        <nav className="flex-1 space-y-px overflow-y-auto px-2 pb-3" aria-label="Categorías">
          {CATEGORIAS.map((cat) => {
            const isActive = categoriaActiva === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setCategoriaActiva(cat.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full rounded-lg px-2.5 py-[7px] text-left text-sm transition-colors duration-75 ${
                  isActive
                    ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                } ${!cat.disponible ? 'opacity-60' : ''}`}
              >
                {cat.label}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* ── Panel derecho ── */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">

        {/* Peso global del paciente: el dato que comparten todas las calculadoras */}
        <div className="flex flex-shrink-0 flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-800 dark:bg-slate-900">
          <label htmlFor="peso-paciente" className="whitespace-nowrap text-sm font-semibold text-slate-900 dark:text-white">
            Peso del paciente
          </label>

          <div className="flex items-center gap-2">
            <input
              id="peso-paciente"
              type="number"
              min="0"
              step="0.1"
              value={pesoInput}
              onChange={(e) => setPesoInput(e.target.value)}
              placeholder="25"
              className="input w-28 py-1.5 tabular"
            />

            <div className="flex items-center gap-0.5 rounded-lg border border-slate-300 p-0.5 dark:border-slate-700" role="group" aria-label="Unidad de peso">
              {['kg', 'lb'].map((u) => (
                <button
                  key={u}
                  onClick={() => setUnidadPeso(u)}
                  aria-pressed={unidadPeso === u}
                  className={`rounded-md px-2.5 py-0.5 text-xs font-semibold transition-colors duration-75 ${
                    unidadPeso === u
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          {pesoInput !== '' && (
            <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">
              {unidadPeso === 'kg'
                ? `= ${(parseFloat(pesoInput) * 2.20462).toFixed(2)} lb`
                : `= ${(parseFloat(pesoInput) / 2.20462).toFixed(3)} kg`}
            </span>
          )}

          {/* Selector compacto en pantallas sin índice lateral */}
          <select
            value={categoriaActiva || ''}
            onChange={(e) => setCategoriaActiva(e.target.value || null)}
            className="input ml-auto w-auto py-1.5 md:hidden"
            aria-label="Categoría"
          >
            <option value="">Todas</option>
            {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>

          {categoriaObj && (
            <span className="ml-auto hidden text-sm font-semibold text-slate-900 dark:text-white md:inline">
              {categoriaObj.label}
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {renderPanel()}
        </div>
      </div>
    </div>
  );
}
