import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { authService } from '../services/authService';
import { mensajeError } from '../lib/queryClient';
import AuthLayout, { AvisoAcceso } from '../components/AuthLayout';

// ─────────────────────────────────────────────────────────────
// RegistroClinica — alta de una clínica nueva
// Ruta pública: /registro   ·   POST → /api/clinicas/registro
// ─────────────────────────────────────────────────────────────

export default function RegistroClinica() {
  const navigate = useNavigate();
  useEffect(() => { document.title = 'Registra tu clínica | Vai-Vet'; }, []);

  const [nombre,    setNombre]    = useState('');
  const [email,     setEmail]     = useState('');
  const [password,  setPassword]  = useState('');
  const [confirm,   setConfirm]   = useState('');
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [showPass,  setShowPass]  = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      await authService.registrarClinica({ nombre, email, password });
      navigate('/login', {
        state: { successMsg: 'Clínica registrada. Ya puedes iniciar sesión con su correo.' },
      });
    } catch (err) {
      setError(mensajeError(err, 'No hubo conexión con el servidor. Inténtalo de nuevo en un momento.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Registra tu clínica</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        Esta será la cuenta administradora. Después podrás dar de alta a tu personal.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="reg-nombre" className="input-label">Nombre de la clínica</label>
          <input
            id="reg-nombre"
            type="text"
            required
            autoComplete="organization"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Clínica Veterinaria San Roque"
            className="input py-2.5"
          />
        </div>

        <div>
          <label htmlFor="reg-email" className="input-label">Correo de la clínica</label>
          <input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="contacto@miclinica.com"
            className="input py-2.5"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-pass" className="input-label">Contraseña</label>
            <input
              id="reg-pass"
              type={showPass ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input py-2.5"
            />
          </div>
          <div>
            <label htmlFor="reg-conf" className="input-label">Repite la contraseña</label>
            <input
              id="reg-conf"
              type={showPass ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="input py-2.5"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
          <input type="checkbox" checked={showPass} onChange={(e) => setShowPass(e.target.checked)} />
          Mostrar contraseñas
        </label>

        {error && <AvisoAcceso>{error}</AvisoAcceso>}

        <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
          {loading ? 'Registrando…' : 'Registrar clínica'}
        </button>
      </form>

      <p className="mt-6 border-t border-slate-200 pt-5 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">
          Inicia sesión
        </Link>
      </p>
    </AuthLayout>
  );
}
