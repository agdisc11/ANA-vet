import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authService } from '../services/authService';
import { mensajeError } from '../lib/queryClient';
import AuthLayout, { AvisoAcceso } from '../components/AuthLayout';

// ─────────────────────────────────────────────────────────────
// /restablecer?token=… — llega desde el enlace del correo.
// Primero confirma que el enlace sigue sirviendo (para no hacer escribir
// la contraseña en balde) y después la cambia.
// ─────────────────────────────────────────────────────────────

const MIN = 6;

export default function RestablecerPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  useEffect(() => { document.title = 'Elige tu contraseña nueva | Vai-Vet'; }, []);

  const [estado, setEstado] = useState('revisando'); // revisando | valido | invalido
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) { setEstado('invalido'); return; }
    authService.verificarEnlace(token)
      .then((r) => setEstado(r.valido ? 'valido' : 'invalido'))
      .catch(() => setEstado('invalido'));
  }, [token]);

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < MIN) { setError(`La contraseña debe tener al menos ${MIN} caracteres.`); return; }
    if (password !== confirm) { setError('Las contraseñas no coinciden.'); return; }
    setGuardando(true);
    try {
      const r = await authService.restablecerPassword(token, password);
      navigate('/login', { replace: true, state: { successMsg: r.mensaje } });
    } catch (err) {
      setError(mensajeError(err, 'No se pudo cambiar la contraseña. Inténtalo de nuevo.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <AuthLayout>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Elige tu contraseña nueva</h1>

      {estado === 'revisando' && (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Revisando el enlace…</p>
      )}

      {estado === 'invalido' && (
        <div className="mt-6 space-y-5">
          <AvisoAcceso>Este enlace ya no sirve: caducó (dura 30 minutos) o ya se usó.</AvisoAcceso>
          <Link to="/recuperar" className="btn-primary w-full py-2.5">Pedir un enlace nuevo</Link>
        </div>
      )}

      {estado === 'valido' && (
        <form onSubmit={guardar} className="mt-6 space-y-4">
          <div>
            <label htmlFor="rest-pass" className="input-label">Contraseña nueva</label>
            <input
              id="rest-pass"
              type={showPass ? 'text' : 'password'}
              required
              minLength={MIN}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input py-2.5"
            />
          </div>
          <div>
            <label htmlFor="rest-conf" className="input-label">Repítela</label>
            <input
              id="rest-conf"
              type={showPass ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="input py-2.5"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={showPass} onChange={(e) => setShowPass(e.target.checked)} />
            Mostrar contraseñas
          </label>
          {error && <AvisoAcceso>{error}</AvisoAcceso>}
          <button type="submit" disabled={guardando} className="btn-primary w-full py-2.5">
            {guardando ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
