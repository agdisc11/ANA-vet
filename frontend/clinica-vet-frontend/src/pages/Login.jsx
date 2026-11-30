import { useEffect, useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthLayout, { AvisoAcceso } from '../components/AuthLayout';

// ─────────────────────────────────────────────────────────────
// Login — inicio de sesión doble (Vai-Vet)
//   Clínica:  la cuenta administradora
//   Personal: veterinarios, recepción, auxiliares y estilistas
// ─────────────────────────────────────────────────────────────

const TAB_CLINICA  = 'clinica';
const TAB_EMPLEADO = 'empleado';

const tabMeta = {
  [TAB_CLINICA]: {
    label:       'Clínica',
    placeholder: 'correo@miclinica.com',
    btnText:     'Entrar como clínica',
    hint:        'Cuenta administradora: personal, reportes y configuración.',
  },
  [TAB_EMPLEADO]: {
    label:       'Personal',
    placeholder: 'nombre@miclinica.com',
    btnText:     'Entrar',
    hint:        'Veterinarios, recepción, auxiliares y estilistas. Verás las secciones de tu rol.',
  },
};

export default function Login() {
  const { loginClinica, loginEmpleado } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { document.title = 'Inicia sesión | Vai-Vet'; }, []);

  const location = useLocation();
  const successMsg = location.state?.successMsg || '';

  const [activeTab, setActiveTab] = useState(TAB_CLINICA);
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [showPass, setShowPass] = useState(false);

  // Limpia el formulario al cambiar de pestaña
  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setEmail('');
    setPassword('');
    setError('');
    setShowPass(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (activeTab === TAB_CLINICA) {
        await loginClinica(email, password);
      } else {
        await loginEmpleado(email, password);
      }
      navigate('/', { replace: true });
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        'El correo o la contraseña no coinciden. Revísalos e inténtalo de nuevo.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const meta = tabMeta[activeTab];

  return (
    <AuthLayout>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Inicia sesión</h1>

      {/* Tipo de cuenta: control segmentado */}
      <div role="tablist" aria-label="Tipo de cuenta" className="mt-6 grid grid-cols-2 rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
        {[TAB_CLINICA, TAB_EMPLEADO].map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleTabChange(tab)}
              className={`rounded-md py-1.5 text-sm font-medium transition-colors duration-75 ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {tabMeta[tab].label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{meta.hint}</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {successMsg && <AvisoAcceso tipo="exito">{successMsg}</AvisoAcceso>}

        <div>
          <label htmlFor="login-email" className="input-label">Correo electrónico</label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={meta.placeholder}
            className="input py-2.5"
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="login-pass" className="input-label">Contraseña</label>
            <Link
              to="/recuperar"
              state={{ email }}
              className="text-xs font-medium text-violet-700 underline-offset-2 hover:underline dark:text-violet-300"
            >
              ¿La olvidaste?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-pass"
              type={showPass ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input py-2.5 pr-20"
            />
            <button
              type="button"
              onClick={() => setShowPass(!showPass)}
              className="absolute inset-y-0 right-1 my-1 rounded-md px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {showPass ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
        </div>

        {error && <AvisoAcceso>{error}</AvisoAcceso>}

        <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
          {loading ? 'Verificando…' : meta.btnText}
        </button>
      </form>

      {activeTab === TAB_CLINICA && (
        <p className="mt-6 border-t border-slate-200 pt-5 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
          ¿Tu clínica aún no tiene cuenta?{' '}
          <Link to="/registro" className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">
            Regístrala
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
