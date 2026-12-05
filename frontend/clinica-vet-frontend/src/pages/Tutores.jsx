import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { plegar } from '../lib/texto';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { PageHeader, SearchInput, DataTable, Pagination, FormPanel, FormField } from '../components/ui';
import { useClientTable } from '../hooks/useClientTable';
import { useTutores, useCrearTutor, useDarDeBajaTutor, useVetarTutor } from '../hooks/useTutores';
import { mensajeError } from '../lib/queryClient';

const PAGE_SIZE = 10;
const EMPTY = { nombre: '', apellidos: '', telefono: '', whatsapp: '', correo: '', direccion: '' };

/** Campos sueltos donde también busca el filtro de la tabla. */
const CAMPOS_BUSCABLES = ['telefono', 'whatsapp', 'correo', 'direccion', 'codigo'];

const CAMPOS = [
  { key: 'nombre', label: 'Nombre *', placeholder: 'Nombre' },
  { key: 'apellidos', label: 'Apellidos', placeholder: 'Apellidos' },
  { key: 'telefono', label: 'Teléfono', placeholder: '555-000-0000' },
  { key: 'whatsapp', label: 'WhatsApp', placeholder: '555-000-0000' },
  { key: 'correo', label: 'Correo', placeholder: 'correo@ejemplo.com' },
  { key: 'direccion', label: 'Dirección', placeholder: 'Calle, colonia, ciudad' },
];

function EstatusBadge({ estatus }) {
  const estilo =
    estatus === 'vetado' ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'
    : estatus === 'inactivo' ? 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400'
    : 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400';
  const texto = estatus === 'vetado' ? 'Vetado' : estatus === 'inactivo' ? 'Inactivo' : 'Activo';
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ml-2 ${estilo}`}>{texto}</span>;
}

export default function Tutores() {
  const { search } = useLocation();
  const { tipo, user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  // Puede vetar/dar de baja: Administrador o Veterinario (rol_id 2).
  const puedeGestionar = tipo === 'clinica' || (tipo === 'empleado' && Number(user?.rol_id) === 2);

  const { data: tutores = [], isLoading: loading } = useTutores();
  const crearTutor = useCrearTutor();
  const darDeBajaMut = useDarDeBajaTutor();
  const vetarMut = useVetarTutor();

  const [form, setForm] = useState(EMPTY);
  const [mostrarForm, setMostrarForm] = useState(false);

  // Filtro propio en vez de searchKeys porque debe casar el nombre
  // COMPLETO: "Carlos Mendoza" no está en ninguna columna suelta
  // (nombre y apellidos van separados) y es justo lo que manda el
  // deep-link de la búsqueda global. Además ignora acentos.
  const buscarTutor = useCallback((tutor, q) => {
    const consulta = plegar(q);
    const campos = [
      `${tutor.nombre ?? ''} ${tutor.apellidos ?? ''}`,
      ...CAMPOS_BUSCABLES.map((campo) => tutor[campo]),
    ];
    return campos.some((valor) => plegar(valor).includes(consulta));
  }, []);

  const { query, setQuery, page, setPage, totalPages, filtered, pageItems } = useClientTable(
    tutores,
    { searchFn: buscarTutor, pageSize: PAGE_SIZE }
  );

  useEffect(() => {
    const params = new URLSearchParams(search);
    if (params.get('action') === 'new') {
      setMostrarForm(true);
      window.history.replaceState({}, '', '/tutores');
    }
    // La búsqueda global (Ctrl+K) manda aquí con ?q=<nombre>: el tutor
    // no tiene vista propia, así que se abre el listado ya filtrado.
    const q = params.get('q');
    if (q) {
      setQuery(q);
      window.history.replaceState({}, '', '/tutores');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const darDeBaja = async (tutor) => {
    const ok = await confirm({
      title: 'Dar de baja al tutor',
      message: `${tutor.nombre} ${tutor.apellidos} quedará inactivo. ¿Deseas continuar?`,
      confirmText: 'Dar de baja', tone: 'warning',
    });
    if (!ok) return;
    try {
      await darDeBajaMut.mutateAsync(tutor.id);
      toast.success(`${tutor.nombre} fue dado de baja`);
    } catch (e) {
      toast.error(mensajeError(e, 'Error al dar de baja al tutor. Inténtalo de nuevo.'));
    }
  };

  const vetar = async (tutor) => {
    const ok = await confirm({
      title: 'Vetar tutor',
      message: `${tutor.nombre} ${tutor.apellidos} quedará vetado y no podrá recibir servicios. ¿Deseas continuar?`,
      confirmText: 'Vetar', tone: 'danger',
    });
    if (!ok) return;
    try {
      await vetarMut.mutateAsync(tutor.id);
      toast.success(`${tutor.nombre} fue vetado`);
    } catch (e) {
      toast.error(mensajeError(e, 'Error al vetar al tutor. Inténtalo de nuevo.'));
    }
  };

  const guardar = async () => {
    if (!form.nombre.trim()) { toast.warning('El nombre del tutor es obligatorio'); return; }
    try {
      const nuevo = await crearTutor.mutateAsync(form);
      setForm(EMPTY);
      setMostrarForm(false);
      toast.success(nuevo?.codigo
        ? `${form.nombre} se registró con el código ${nuevo.codigo}`
        : `${form.nombre} se registró correctamente`);
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo registrar el tutor'));
    }
  };

  const columns = [
    { header: 'Código', cell: (t) => (t.codigo
      ? <span className="inline-block whitespace-nowrap rounded-md bg-violet-50 px-2 py-0.5 text-sm font-bold tracking-wide tabular-nums text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{t.codigo}</span>
      : <span className="text-slate-400">—</span>) },
    {
      header: 'Nombre',
      className: 'font-semibold text-slate-800 dark:text-slate-200',
      cell: (t) => <>{t.nombre} {t.apellidos}<EstatusBadge estatus={t.estatus} /></>,
    },
    { header: 'Teléfono', cell: (t) => t.telefono || '—' },
    { header: 'WhatsApp', cell: (t) => t.whatsapp || '—' },
    { header: 'Correo', cell: (t) => t.correo || '—' },
    { header: 'Dirección', cell: (t) => t.direccion || '—', className: 'text-slate-500 dark:text-slate-400' },
    {
      header: 'Acciones',
      stopPropagation: true,
      cell: (t) => (
        <div className="flex items-center gap-1.5">
          {puedeGestionar && (
            <button
              onClick={() => darDeBaja(t)}
              disabled={t.estatus === 'inactivo' || t.estatus === 'vetado'}
              className="whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed dark:text-slate-300 dark:hover:bg-slate-800"
              title="Dar de baja al tutor"
            >
              Dar de baja
            </button>
          )}
          {puedeGestionar && (
            <button
              onClick={() => vetar(t)}
              disabled={t.estatus === 'vetado'}
              className="whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed dark:text-red-300 dark:hover:bg-red-950"
              title="Vetar tutor"
            >
              Vetar
            </button>
          )}
          {!puedeGestionar && <span className="text-xs text-slate-400">—</span>}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Tutores"
        subtitle={`${tutores.length} propietario${tutores.length !== 1 ? 's' : ''} registrado${tutores.length !== 1 ? 's' : ''}`}
        action={
          <button onClick={() => { setMostrarForm(!mostrarForm); setForm(EMPTY); }} className="btn-primary">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Nuevo tutor
          </button>
        }
      />

      <FormPanel
        open={mostrarForm}
        onClose={() => setMostrarForm(false)}
        title="Registrar tutor"
        footer={
          <>
            <button onClick={guardar} disabled={crearTutor.isPending || !form.nombre.trim()} className="btn-success disabled:opacity-50">
              {crearTutor.isPending ? 'Guardando…' : 'Guardar tutor'}
            </button>
            <button onClick={() => setMostrarForm(false)} className="btn-secondary">Cancelar</button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {CAMPOS.map((c) => (
            <FormField
              key={c.key}
              label={c.label}
              placeholder={c.placeholder}
              value={form[c.key]}
              onChange={(v) => setForm({ ...form, [c.key]: v })}
            />
          ))}
        </div>
      </FormPanel>

      <SearchInput value={query} onChange={setQuery} placeholder="Buscar por nombre, teléfono, correo..." className="mb-4" />

      <DataTable
        columns={columns}
        data={pageItems}
        loading={loading}
        empty={{
          title: 'Sin tutores registrados',
          hint: query ? 'Intenta con otra búsqueda' : undefined,
          icon: (
            <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.4}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          ),
        }}
      />

      <Pagination page={page} totalPages={totalPages} onChange={setPage} totalItems={filtered.length} />
    </div>
  );
}
