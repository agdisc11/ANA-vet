import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { useStats } from '../hooks/useDashboard';
import { reportsService } from '../services/reportsService';
import { PageHeader } from '../components/ui';

const reportes = [
  { tipo: 'general', label: 'Reporte general', desc: 'Resumen de toda la clínica: tutores, pacientes y procedimientos' },
  { tipo: 'pacientes', label: 'Pacientes', desc: 'Listado de animales registrados con su tutor' },
  { tipo: 'consultas', label: 'Consultas', desc: 'Historial de consultas con motivo y diagnóstico' },
  { tipo: 'hospitalizaciones', label: 'Hospitalizaciones', desc: 'Ingresos, estancias y altas' },
  { tipo: 'cirugias', label: 'Cirugías', desc: 'Procedimientos quirúrgicos y personal a cargo' },
  { tipo: 'vacunas', label: 'Vacunas', desc: 'Aplicaciones y próximos refuerzos' },
];

const statLabels = { tutores: 'Tutores', pacientes: 'Pacientes', consultas: 'Consultas', hospitalizaciones: 'Hospitalizaciones', cirugias: 'Cirugías', vacunas: 'Vacunas' };

export default function Reportes() {
  const toast = useToast();
  const { data: stats, isLoading: cargando } = useStats();
  const [generando, setGenerando] = useState(null);

  const generarPDF = async (tipo) => {
    try {
      setGenerando(tipo);
      await reportsService.descargarReporte(tipo);
      toast.success('PDF descargado');
    } catch {
      toast.error('No se pudo generar el PDF. Inténtalo de nuevo.');
    } finally {
      setGenerando(null);
    }
  };

  return (
    <div>
      <PageHeader title="Reportes" subtitle="Totales de la clínica y reportes en PDF con los datos más recientes" />

      {cargando ? (
        <div className="mb-8 h-[92px] animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
      ) : stats && (
        <dl className="mb-8 grid grid-cols-2 divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x">
          {Object.entries(stats).map(([key, value]) => (
            <div key={key} className="px-5 py-4">
              <dt className="text-sm text-slate-500 dark:text-slate-400">{statLabels[key] || key}</dt>
              <dd className="mt-1 text-[1.75rem] font-bold leading-none tabular-nums text-slate-900 dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">Descargar reportes</h2>
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {reportes.map((r) => (
            <li key={r.tipo} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{r.label}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">{r.desc}</p>
              </div>
              <button
                onClick={() => generarPDF(r.tipo)}
                disabled={!!generando}
                className="btn-secondary py-1.5"
              >
                {generando === r.tipo ? 'Generando…' : 'Descargar PDF'}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
