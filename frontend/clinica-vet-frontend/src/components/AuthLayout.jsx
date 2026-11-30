import { Link } from 'react-router-dom';
import logoClinica from '../assets/logo_clinica.png';

/**
 * Marco de las pantallas sin sesión (login y registro).
 *
 * A la izquierda, la ilustración del logo a gran tamaño: es lo único
 * "de marca" que tiene la app y aquí se le da espacio. A la derecha, el
 * formulario sobre papel, sin tarjetas flotantes ni efectos.
 */
export default function AuthLayout({ children }) {
  return (
    <div className="h-screen overflow-y-auto bg-slate-50 dark:bg-slate-950 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex lg:flex-col">
        <div className="px-12 pt-12">
          <p className="text-lg font-bold text-slate-900 dark:text-white">Vai-Vet</p>
          <p className="mt-10 max-w-sm text-[2rem] font-bold leading-[1.15] tracking-tight text-slate-900 dark:text-white">
            La agenda, los expedientes y el internamiento de tu clínica en un mismo lugar.
          </p>
          <p className="mt-4 max-w-sm text-base leading-relaxed text-slate-500 dark:text-slate-400">
            Para veterinarios, recepción, auxiliares y estética. Cada quien ve lo que necesita para su turno.
          </p>
        </div>
        <img
          src={logoClinica}
          alt="Ilustración de un chihuahua, logotipo de Vai-Vet"
          className="pointer-events-none mt-auto w-[78%] max-w-[560px] self-end select-none dark:opacity-90"
        />
      </aside>

      <main className="flex min-h-full items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[380px]">
          {/* Marca compacta: solo en pantallas sin la columna ilustrada */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src={logoClinica} alt="" className="h-12 w-12 rounded-lg bg-white object-cover object-top" />
            <p className="text-lg font-bold text-slate-900 dark:text-white">Vai-Vet</p>
          </div>
          {children}
          <p className="mt-10 flex gap-4 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/terminos" className="hover:text-slate-800 hover:underline dark:hover:text-slate-200">Términos y condiciones</Link>
            <Link to="/privacidad" className="hover:text-slate-800 hover:underline dark:hover:text-slate-200">Aviso de privacidad</Link>
          </p>
        </div>
      </main>
    </div>
  );
}

/** Aviso dentro de formularios de acceso (éxito o error). */
export function AvisoAcceso({ tipo = 'error', children }) {
  const estilos = tipo === 'exito'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
    : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200';
  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2.5 text-sm ${estilos}`}>
      {children}
    </div>
  );
}
