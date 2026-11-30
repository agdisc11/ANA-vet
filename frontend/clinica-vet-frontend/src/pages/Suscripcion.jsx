import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { useSuscripcion, useContratarPlan, usePortalPagos } from '../hooks/useSuscripcion';
import { mensajeError } from '../lib/queryClient';
import { fechaLarga } from '../lib/formato';

const pesos = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(n);
const usuarios = (n) => (n == null ? 'Usuarios sin límite' : `Hasta ${n} ${n === 1 ? 'usuario' : 'usuarios'}`);

/**
 * Lugares del equipo como casillas: ocupados, libres y en pausa (los que
 * pasan del límite cuando el plan venció). Con plan sin límite se dibujan
 * solo los ocupados más uno libre.
 */
function Lugares({ limite, activos }) {
  const total = limite == null ? activos + 1 : Math.max(limite, activos);
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={`${activos} de ${limite ?? 'sin límite de'} lugares ocupados`}>
      {Array.from({ length: total }, (_, i) => {
        const ocupado = i < activos;
        const enPausa = limite != null && i >= limite;
        return (
          <li
            key={i}
            title={enPausa ? 'En pausa: no puede iniciar sesión' : ocupado ? 'Ocupado' : 'Libre'}
            className={`h-8 w-8 rounded-md border ${
              enPausa
                ? 'border-amber-400 bg-[repeating-linear-gradient(135deg,theme(colors.amber.100)_0_4px,transparent_4px_8px)] dark:border-amber-600 dark:bg-[repeating-linear-gradient(135deg,theme(colors.amber.900)_0_4px,transparent_4px_8px)]'
                : ocupado
                  ? 'border-teal-600 bg-teal-600 dark:border-teal-400 dark:bg-teal-400'
                  : 'border-dashed border-slate-300 dark:border-slate-600'
            }`}
          />
        );
      })}
    </ul>
  );
}

function Aviso({ tono = 'ambar', children, accion }) {
  const tonos = {
    ambar: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-100',
    neutro: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200',
  };
  return (
    <div className={`flex flex-col gap-3 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${tonos[tono]}`}>
      <p className="leading-relaxed">{children}</p>
      {accion}
    </div>
  );
}

export default function Suscripcion() {
  const toast = useToast();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const volvioDePagar = params.get('pago') === 'ok';
  const [esperando, setEsperando] = useState(volvioDePagar);

  const { data: s, isLoading, isError, error } = useSuscripcion({ refetchInterval: esperando ? 2000 : false });
  const contratar = useContratarPlan();
  const portal = usePortalPagos();

  // Al volver de Stripe el pago lo confirma el webhook, no la URL: se
  // consulta cada 2 s hasta ver el plan nuevo (máximo 40 s).
  useEffect(() => {
    const pago = params.get('pago');
    if (!pago) return;
    if (pago === 'cancelado') toast.info('Cancelaste el pago. No se hizo ningún cargo.');
    setParams({}, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!esperando || !s) return;
    if (s.plan !== 'basico' && s.estado === 'activa') {
      setEsperando(false);
      toast.success(`Listo: tu clínica ya tiene el plan ${s.planes.find((p) => p.clave === s.plan)?.nombre}.`);
    }
  }, [esperando, s, toast]);

  useEffect(() => {
    if (!esperando) return undefined;
    const t = setTimeout(() => {
      setEsperando(false);
      toast.info('Stripe aún no confirma el pago. Si se cobró, el plan se activa en unos minutos.');
    }, 40_000);
    return () => clearTimeout(t);
  }, [esperando, toast]);

  if (isLoading) return <div className="space-y-6"><PageHeader title="Plan y pagos" /><div className="card h-48 animate-pulse" /></div>;
  if (isError) return <div className="space-y-6"><PageHeader title="Plan y pagos" /><Aviso>{mensajeError(error, 'No se pudo cargar tu plan.')}</Aviso></div>;

  const actual = s.planes.find((p) => p.clave === s.plan);
  const contratado = s.planes.find((p) => p.clave === s.plan_contratado);
  const conStripe = s.pagos_en_linea && s.administrado_en_stripe;

  const elegir = async (plan) => {
    if (s.administrado_en_stripe && s.plan_contratado !== 'basico') {
      const ok = await confirm({
        title: `¿Cambiar al plan ${plan.nombre}?`,
        message: `Se cobrará ${pesos(plan.precio_mensual)} al mes con la tarjeta registrada. Este mes se ajusta en proporción a los días que quedan.`,
        confirmText: `Cambiar a ${plan.nombre}`,
      });
      if (!ok) return;
    }
    try {
      const r = await contratar.mutateAsync(plan.clave);
      if (r.url) window.location.assign(r.url);
      else toast.success(`Cambiaste al plan ${plan.nombre}.`);
    } catch (err) {
      toast.error(mensajeError(err, 'No se pudo iniciar el pago.'));
    }
  };

  const abrirPortal = async () => {
    try {
      const r = await portal.mutateAsync();
      window.location.assign(r.url);
    } catch (err) {
      toast.error(mensajeError(err, 'No se pudo abrir el portal de pagos.'));
    }
  };

  const whatsapp = (plan) => s.ventas_whatsapp
    && `https://wa.me/${s.ventas_whatsapp}?text=${encodeURIComponent(`Hola, quiero contratar el plan ${plan.nombre} de Vai-Vet.`)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plan y pagos"
        subtitle="Cuántas personas de tu equipo pueden entrar a Vai-Vet"
        action={conStripe && (
          <button type="button" onClick={abrirPortal} disabled={portal.isPending} className="btn-secondary">
            {portal.isPending ? 'Abriendo…' : 'Tarjeta y facturas'}
          </button>
        )}
      />

      {esperando && <Aviso tono="neutro">Confirmando tu pago con Stripe…</Aviso>}

      {s.vencido && (
        <Aviso
          accion={conStripe && <button type="button" onClick={abrirPortal} className="btn-primary shrink-0">Actualizar tarjeta</button>}
        >
          No se pudo cobrar tu plan {contratado?.nombre}. Mientras tanto aplica el Básico
          {s.usuarios_en_pausa > 0 && <>: <strong>{s.usuarios_en_pausa} {s.usuarios_en_pausa === 1 ? 'usuario está en pausa' : 'usuarios están en pausa'}</strong> y no pueden iniciar sesión</>}.
          Ningún dato se borra.
        </Aviso>
      )}
      {!s.vencido && s.usuarios_en_pausa > 0 && (
        <Aviso accion={<Link to="/empleados" className="btn-secondary shrink-0">Ver empleados</Link>}>
          Tienes {s.usuarios_activos} usuarios y tu plan cubre {s.limite_usuarios}:{' '}
          <strong>{s.usuarios_en_pausa} {s.usuarios_en_pausa === 1 ? 'está en pausa' : 'están en pausa'}</strong> y no
          {s.usuarios_en_pausa === 1 ? ' puede' : ' pueden'} iniciar sesión. Cambia de plan o desactiva a quien ya no lo use.
        </Aviso>
      )}
      {!s.vencido && s.estado === 'por_vencer' && s.vence && (
        <Aviso tono="neutro">Tu plan {contratado?.nombre} termina el {fechaLarga(s.vence)} y no se renovará. Después aplica el Básico.</Aviso>
      )}

      {/* Tu plan */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Tu plan</p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">{actual.nombre}</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {actual.precio_mensual ? `${pesos(actual.precio_mensual)} al mes` : 'Sin costo'}
              {s.vence && !s.vencido && s.estado === 'activa' && <>, se renueva el {fechaLarga(s.vence)}</>}
            </p>
          </div>
          <div className="md:text-right">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              <strong className="text-slate-900 dark:text-white">{s.usuarios_activos}</strong>
              {s.limite_usuarios == null ? ' usuarios activos' : ` de ${s.limite_usuarios} usuarios`}
            </p>
            <div className="mt-2 md:flex md:justify-end"><Lugares limite={s.limite_usuarios} activos={s.usuarios_activos} /></div>
          </div>
        </div>
        <p className="mt-5 border-t border-slate-100 pt-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Cuenta cada persona del equipo con acceso activo. La cuenta de la clínica no ocupa lugar.{' '}
          <Link to="/empleados" className="font-semibold text-teal-700 hover:underline dark:text-teal-300">Ver empleados</Link>
        </p>
      </section>

      {/* Planes */}
      <section aria-labelledby="planes" className="space-y-3">
        <h2 id="planes" className="text-base font-bold text-slate-900 dark:text-white">Planes</h2>
        <ul className="card divide-y divide-slate-100 dark:divide-slate-800">
          {s.planes.map((plan) => {
            const esActual = plan.clave === s.plan && !(s.vencido && plan.clave === 'basico');
            const cabe = plan.max_usuarios == null || s.usuarios_activos <= plan.max_usuarios;
            return (
              <li key={plan.clave} className={`flex flex-col gap-4 p-5 sm:flex-row sm:items-center ${esActual ? 'bg-teal-50/60 dark:bg-teal-900/10' : ''}`}>
                <div className="flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">{plan.nombre}</h3>
                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{usuarios(plan.max_usuarios)}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{plan.descripcion}</p>
                </div>
                <p className="text-right text-lg font-bold tabular-nums text-slate-900 dark:text-white sm:w-36">
                  {plan.precio_mensual ? <>{pesos(plan.precio_mensual)}<span className="text-sm font-medium text-slate-500 dark:text-slate-400"> /mes</span></> : 'Gratis'}
                </p>
                <div className="sm:w-48 sm:text-right">
                  {esActual ? (
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-300">
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" /></svg>
                      Tu plan
                    </span>
                  ) : plan.clave === 'basico' ? (
                    conStripe
                      ? <button type="button" onClick={abrirPortal} className="btn-secondary w-full sm:w-auto">Cancelar plan</button>
                      : !cabe && <span className="text-xs text-slate-500 dark:text-slate-400">Tienes {s.usuarios_activos} usuarios</span>
                  ) : s.pagos_en_linea ? (
                    <button type="button" onClick={() => elegir(plan)} disabled={contratar.isPending} className="btn-primary w-full sm:w-auto">
                      {contratar.isPending && contratar.variables === plan.clave ? 'Abriendo pago…' : `Contratar ${plan.nombre}`}
                    </button>
                  ) : whatsapp(plan) ? (
                    <a href={whatsapp(plan)} target="_blank" rel="noreferrer" className="btn-primary w-full sm:w-auto">Contratar por WhatsApp</a>
                  ) : (
                    <span className="text-xs text-slate-500 dark:text-slate-400">Escribe a Vai-Vet para activarlo</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Precios en pesos mexicanos, con cobro mensual{s.pagos_en_linea ? ' con tarjeta a través de Stripe. Puedes cancelar cuando quieras desde "Tarjeta y facturas".' : '.'}{' '}
          Al contratar aceptas los <Link to="/terminos" target="_blank" className="underline underline-offset-2">Términos y condiciones</Link>.
        </p>
      </section>
    </div>
  );
}
