import { Link } from 'react-router-dom';
import logoClinica from '../assets/logo_clinica.png';

// ─────────────────────────────────────────────────────────────
// NotFound — Página 404 para rutas inexistentes.
// ─────────────────────────────────────────────────────────────
export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-start justify-center gap-6 sm:flex-row sm:items-center">
      <img src={logoClinica} alt="" className="w-40 flex-shrink-0 select-none" />
      <div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Error 404</p>
        <h1 className="mt-1 text-[1.75rem] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
          No encontramos esta página
        </h1>
        <p className="mt-2 max-w-sm text-sm text-slate-600 dark:text-slate-400">
          La dirección no existe o cambió. Revisa el enlace o vuelve al inicio.
        </p>
        <Link to="/" className="btn-primary mt-5">Volver al inicio</Link>
      </div>
    </div>
  );
}
