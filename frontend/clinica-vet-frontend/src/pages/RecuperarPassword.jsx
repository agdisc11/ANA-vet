import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { authService } from '../services/authService';
import { mensajeError } from '../lib/queryClient';
import AuthLayout, { AvisoAcceso } from '../components/AuthLayout';

// ─────────────────────────────────────────────────────────────
// /recuperar — pide el enlace para elegir una contraseña nueva.
// Sirve para la cuenta de la clínica y para el personal: el backend
// busca el correo en las dos y responde igual exista o no.
// ─────────────────────────────────────────────────────────────

export default function RecuperarPassword() {
  const location = useLocation();
  useEffect(() => { document.title = 'Recupera tu contraseña | Vai-Vet'; }, []);

  const [email, setEmail] = useState(location.state?.email || '');
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState('');
  const [error, setError] = useState('');

  const enviar = async (e) => {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      const r = await authService.solicitarRecuperacion(email.trim());
      setEnviado(r.mensaje);
    } catch (err) {
      setError(mensajeError(err, 'No hubo conexión con el servidor. Inténtalo de nuevo en un momento.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <AuthLayout>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Recupera tu contraseña</h1>

      {enviado ? (
        <div className="mt-6 space-y-5">
          <AvisoAcceso tipo="exito">{enviado}</AvisoAcceso>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            El enlace dura 30 minutos y sirve una sola vez. Si no llega en unos minutos, vuelve a pedirlo.
            Si tu usuario es un correo que generó la clínica, pide al administrador que te cambie la contraseña.
          </p>
          <Link to="/login" className="btn-secondary w-full py-2.5">Volver a iniciar sesión</Link>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Escribe el correo con el que entras a Vai-Vet y te mandaremos un enlace para elegir una nueva.
          </p>
          <form onSubmit={enviar} className="mt-6 space-y-4">
            <div>
              <label htmlFor="rec-email" className="input-label">Correo electrónico</label>
              <input
                id="rec-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="correo@miclinica.com"
                className="input py-2.5"
              />
            </div>
            {error && <AvisoAcceso>{error}</AvisoAcceso>}
            <button type="submit" disabled={enviando} className="btn-primary w-full py-2.5">
              {enviando ? 'Enviando…' : 'Enviar enlace'}
            </button>
          </form>
          <p className="mt-6 border-t border-slate-200 pt-5 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
            ¿Ya la recordaste?{' '}
            <Link to="/login" className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">
              Inicia sesión
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
