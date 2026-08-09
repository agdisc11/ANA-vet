import { useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/ui';
import PanelHospitalizacion from '../components/internamiento/PanelHospitalizacion';
import PanelCirugia from '../components/internamiento/PanelCirugia';
import { TIPO_CONFIG } from '../components/internamiento/constantes';

// ─────────────────────────────────────────────────────────────
// Internamiento del expediente — hospitalización y cirugía juntas.
//
// Sustituye a las páginas separadas /hospitalizacion/… y /cirugia/…:
// eran dos destinos distintos para lo que la clínica vive como un solo
// episodio del animal. Ahora es una pantalla con dos pestañas.
//
// ?tab=cirugia permite entrar directo a la pestaña correcta desde la
// agenda (una cita de tipo "cirugía" abre aquí ya en su pestaña).
// ─────────────────────────────────────────────────────────────

const PESTANAS = [
  { id: 'hospitalizacion', ...TIPO_CONFIG.hospitalizacion },
  { id: 'cirugia', ...TIPO_CONFIG.cirugia },
];

export default function InternamientoDetalle() {
  const { pacienteId, expedienteId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabInicial = PESTANAS.some((p) => p.id === searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'hospitalizacion';
  const [tab, setTab] = useState(tabInicial);

  const cambiarTab = (id) => {
    setTab(id);
    // replace: cambiar de pestaña no debe llenar el historial del navegador
    setSearchParams({ tab: id }, { replace: true });
  };

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate(`/expediente/${pacienteId}`)} className="back-link">
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Volver al expediente
      </button>

      <PageHeader
        title="Internamiento"
        subtitle="Hospitalización y cirugía del mismo episodio"
        action={
          <button onClick={() => navigate('/internamiento')} className="btn-secondary">
            Ver tablero
          </button>
        }
      />

      {/* Pestañas */}
      <div
        role="tablist"
        aria-label="Tipo de internamiento"
        className="mb-5 inline-flex rounded-xl border border-slate-200 p-1 dark:border-slate-700"
      >
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={tab === p.id}
            onClick={() => cambiarTab(p.id)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              tab === p.id
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {p.icono} {p.label}
          </button>
        ))}
      </div>

      {tab === 'hospitalizacion' ? (
        <PanelHospitalizacion pacienteId={pacienteId} expedienteId={expedienteId} />
      ) : (
        <PanelCirugia expedienteId={expedienteId} />
      )}
    </div>
  );
}
