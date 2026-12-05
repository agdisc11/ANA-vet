import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { crearDocumento, obtenerMembrete, nombreArchivo, dinero, C } from '../lib/documentoPdf';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/ui';
import { pacientesService } from '../services/pacientesService';
import { expedientesService, consultasService } from '../services/clinicoService';
import { serviciosCatalogoService, inventarioService } from '../services/adminService';
import { recibosService } from '../services/recibosService';
import { fechaCorta } from '../lib/formato';


// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
const fmt = (n) => dinero(n);

const hoy = () => fechaCorta(new Date());

const calcularEdad = (fechaNacimiento) => {
  if (!fechaNacimiento) return '—';
  const hoyDate = new Date();
  const nacimiento = new Date(fechaNacimiento);
  if (isNaN(nacimiento)) return fechaNacimiento;
  let anios = hoyDate.getFullYear() - nacimiento.getFullYear();
  let meses = hoyDate.getMonth() - nacimiento.getMonth();
  if (meses < 0) { anios--; meses += 12; }
  // Misma regla que el expediente: meses solo en animales menores de 3 años
  if (anios > 0) return `${anios} año${anios !== 1 ? 's' : ''}${meses > 0 && anios < 3 ? ` ${meses} mes${meses !== 1 ? 'es' : ''}` : ''}`;
  if (meses > 0) return `${meses} mes${meses !== 1 ? 'es' : ''}`;
  const dias = Math.floor((hoyDate - nacimiento) / (1000 * 60 * 60 * 24));
  return `${dias} día${dias !== 1 ? 's' : ''}`;
};

// ─────────────────────────────────────────────────────────────
// Recibo en PDF — mismo diseño que los reportes (lib/documentoPdf)
// ─────────────────────────────────────────────────────────────
const generarPDF = async ({ paciente, expedienteId, consulta, serviciosSeleccionados, total, catalogo, nombreClinica }) => {
  const membrete = await obtenerMembrete(nombreClinica);
  const nombrePaciente = paciente?.nombre || 'Paciente';
  const d = await crearDocumento({
    titulo: 'Recibo de servicios',
    subtitulo: `Expediente ${expedienteId} de ${nombrePaciente}`,
    membrete,
  });

  const edad = paciente?.fecha_nacimiento
    ? calcularEdad(paciente.fecha_nacimiento)
    : (paciente?.edad ? `${paciente.edad} años` : null);

  d.seccion('Paciente');
  d.datos([
    ['Paciente', nombrePaciente],
    ['Especie', paciente?.especie],
    ['Raza', paciente?.raza],
    ['Edad', edad],
    ['Peso', paciente?.peso ? `${paciente.peso} kg` : null],
    ['Tutor', paciente?.tutor],
  ]);

  if (consulta?.motivo_consulta) {
    d.seccion('Motivo de la consulta');
    d.parrafo(consulta.motivo_consulta, { c: C.tinta });
  }

  // Conceptos agrupados por categoría, en el orden del catálogo
  const body = [];
  catalogo.forEach((cat) => {
    const elegidos = cat.servicios.filter((s) => serviciosSeleccionados.some((sel) => sel.id === s.id));
    if (!elegidos.length) return;
    body.push([{ content: cat.categoria, colSpan: 3, styles: { fontStyle: 'bold', fontSize: 8, textColor: C.apagado, cellPadding: { top: 10, bottom: 4, left: 6, right: 6 } } }]);
    elegidos.forEach((s) => body.push([s.nombre, { content: '1', styles: { halign: 'right' } }, { content: dinero(s.precio), styles: { halign: 'right' } }]));
  });

  d.seccion('Conceptos', `${serviciosSeleccionados.length} ${serviciosSeleccionados.length === 1 ? 'concepto' : 'conceptos'}`);
  if (!body.length) {
    d.parrafo('Sin conceptos seleccionados.', { c: C.apagado });
  } else {
    d.tabla(
      ['Concepto', { content: 'Cantidad', styles: { halign: 'right' } }, { content: 'Importe', styles: { halign: 'right' } }],
      body,
      { columnStyles: { 0: { cellWidth: d.ANCHO * 0.64 }, 1: { cellWidth: d.ANCHO * 0.14 }, 2: { cellWidth: d.ANCHO * 0.22 } } }
    );
  }

  // Total: caja destacada alineada con la columna de importes
  d.asegurar(90);
  const x0 = d.M + d.ANCHO * 0.5;
  d.texto('Subtotal', x0 + 14, d.y + 12, { size: 9.5, c: C.secundario });
  d.texto(dinero(total), d.M + d.ANCHO - 14, d.y + 12, { size: 9.5, c: C.secundario, align: 'right' });
  d.doc.setFillColor(...C.marcaClara);
  d.doc.roundedRect(x0, d.y + 22, d.ANCHO * 0.5, 46, 6, 6, 'F');
  d.texto('Total a cobrar', x0 + 14, d.y + 50, { size: 11, bold: true, c: C.marca });
  d.texto(dinero(total), d.M + d.ANCHO - 14, d.y + 53, { size: 20, bold: true, c: C.marca, align: 'right' });
  d.y += 76;

  d.firmas(['Médico veterinario responsable', 'Recibí de conformidad (tutor)']);

  d.guardar(nombreArchivo('recibo', nombrePaciente));
};

// ─────────────────────────────────────────────────────────────
// Componente principal
// ─────────────────────────────────────────────────────────────
export default function Recibo() {
  const { pacienteId, expedienteId } = useParams();
  const navigate = useNavigate();
  const { user, tipo } = useAuth();

  // Datos del paciente / expediente
  const [paciente, setPaciente] = useState(null);
  const [expediente, setExpediente] = useState(null); // eslint-disable-line no-unused-vars
  const [consulta, setConsulta] = useState(null);
  const [loadingData, setLoadingData] = useState(true);

  // Catálogo de servicios cargado desde la BD
  const [catalogo, setCatalogo] = useState([]); // [{ categoria, servicios: [{ id, nombre, precio }] }]
  const [loadingCatalogo, setLoadingCatalogo] = useState(true);
  const [errorCatalogo, setErrorCatalogo] = useState(null);

  // Servicios seleccionados: { [id]: true/false }
  const [seleccionados, setSeleccionados] = useState({});

  // Estado de guardado
  const [guardando, setGuardando] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [mensaje, setMensaje] = useState(null); // { tipo: 'ok'|'error', texto }

  // ── Carga del catálogo desde la BD ────────────────────────
  useEffect(() => {
    const cargarCatalogo = async () => {
      setLoadingCatalogo(true);
      setErrorCatalogo(null);
      try {
        // Servicios del catálogo + productos del inventario (POS, Fase 3.4).
        // Los productos llevan producto_id: al finalizar el recibo el
        // backend descuenta su stock automáticamente.
        const [servicios, productos] = await Promise.all([
          serviciosCatalogoService.listar(),
          inventarioService.listarProductos().catch(() => []),
        ]);

        // La API devuelve un array plano: [{ id, categoria, nombre, precio, ... }]
        // Agrupamos por categoría para mantener la estructura del componente
        const agrupado = servicios.reduce((acc, srv) => {
          const cat = acc.find((c) => c.categoria === srv.categoria);
          // id compuesto: servicios y productos comparten el espacio de selección
          const item = { id: `srv-${srv.id}`, servicio_id: srv.id, nombre: srv.nombre, precio: Number(srv.precio) };
          if (cat) {
            cat.servicios.push(item);
          } else {
            acc.push({ categoria: srv.categoria, servicios: [item] });
          }
          return acc;
        }, []);

        // Los productos del inventario entran como su propia categoría
        const conStock = (productos || []).filter((p) => Number(p.stock) > 0);
        if (conStock.length > 0) {
          agrupado.push({
            categoria: 'Productos (inventario)',
            servicios: conStock.map((p) => ({
              id: `prod-${p.id}`,
              producto_id: p.id,
              nombre: p.nombre,
              precio: Number(p.precio),
              stock: Number(p.stock),
              unidad: p.unidad,
            })),
          });
        }

        setCatalogo(agrupado);
      } catch (err) {
        console.error('Error cargando catálogo de servicios:', err);
        setErrorCatalogo('No se pudo cargar el catálogo de servicios.');
      } finally {
        setLoadingCatalogo(false);
      }
    };
    cargarCatalogo();
  }, []);

  // ── Carga inicial ──────────────────────────────────────────
  useEffect(() => {
    const cargar = async () => {
      try {
        const [datosPaciente, expedientesPaciente] = await Promise.all([
          pacientesService.obtener(pacienteId),
          expedientesService.listarPorPaciente(pacienteId),
        ]);
        setPaciente(datosPaciente);

        const expEncontrado = expedientesPaciente.find(
          (e) => String(e.id) === String(expedienteId)
        );
        setExpediente(expEncontrado || null);

        // Última consulta del expediente (para el motivo); no es crítica
        try {
          const consultasExp = await consultasService.listarPorExpediente(expedienteId);
          if (consultasExp?.length > 0) {
            setConsulta(consultasExp[consultasExp.length - 1]);
          }
        } catch {
          // No hay consultas, no es error crítico
        }
      } catch (err) {
        console.error('Error cargando datos:', err);
      } finally {
        setLoadingData(false);
      }
    };
    cargar();
  }, [pacienteId, expedienteId]);

  // ── Servicios seleccionados (lista plana) ──────────────────
  const serviciosSeleccionados = catalogo.flatMap((cat) =>
    cat.servicios.filter((s) => seleccionados[s.id])
  );

  const total = serviciosSeleccionados.reduce((acc, s) => acc + s.precio, 0);

  // ── Toggle checkbox ────────────────────────────────────────
  const toggleServicio = useCallback((id) => {
    setSeleccionados((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  // ── Construir payload ──────────────────────────────────────
  // El backend POST /api/recibos espera:
  //   { paciente_id, expediente_id, fecha, motivo_consulta?, items: [{ nombre_servicio, precio_unitario, cantidad }] }
  // El campo "status" se fija siempre en 'borrador' en el INSERT; para finalizar
  // se debe usar PUT /api/recibos/:id con { status: 'finalizado' }.
  // Aquí enviamos todo en el body (sin parámetros en la URL).
  const buildPayload = () => ({
    paciente_id: Number(pacienteId),
    expediente_id: Number(expedienteId),
    fecha: new Date().toISOString().slice(0, 10), // formato YYYY-MM-DD que acepta MySQL
    motivo_consulta: consulta?.motivo || consulta?.motivo_consulta || null,
    items: serviciosSeleccionados.map((s) => ({
      nombre_servicio: s.nombre,
      precio_unitario: s.precio,
      cantidad: 1,
      // Uno u otro: los productos descuentan stock al finalizar (POS)
      servicio_id: s.servicio_id ?? null,
      producto_id: s.producto_id ?? null,
    })),
  });

  // ── Guardar borrador ───────────────────────────────────────
  // POST /api/recibos  →  crea siempre con status 'borrador'
  const guardarBorrador = async () => {
    if (serviciosSeleccionados.length === 0) {
      setMensaje({ tipo: 'error', texto: 'Agrega al menos un servicio antes de guardar.' });
      return;
    }
    setGuardando(true);
    setMensaje(null);
    try {
      await recibosService.crear(buildPayload());
      setMensaje({ tipo: 'ok', texto: 'Borrador guardado correctamente.' });
    } catch (err) {
      const detalle = err?.response?.data?.error || 'Error al guardar el borrador.';
      setMensaje({ tipo: 'error', texto: detalle });
    } finally {
      setGuardando(false);
    }
  };

  // ── Finalizar recibo ───────────────────────────────────────
  // 1) POST /api/recibos  →  crea el recibo (status: borrador)
  // 2) PUT  /api/recibos/:id  →  cambia status a 'finalizado'
  const finalizarRecibo = async () => {
    if (serviciosSeleccionados.length === 0) {
      setMensaje({ tipo: 'error', texto: 'Agrega al menos un servicio antes de finalizar.' });
      return;
    }
    setFinalizando(true);
    setMensaje(null);
    try {
      // Paso 1: crear el recibo
      const { recibo_id: reciboId } = await recibosService.crear(buildPayload());

      // Paso 2: marcarlo como finalizado
      await recibosService.actualizar(reciboId, { status: 'finalizado' });

      setMensaje({ tipo: 'ok', texto: 'Recibo finalizado. Ya cuenta en los ingresos del mes.' });
    } catch (err) {
      const detalle = err?.response?.data?.error || 'Error al finalizar el recibo.';
      setMensaje({ tipo: 'error', texto: detalle });
    } finally {
      setFinalizando(false);
    }
  };

  // ── Exportar PDF ───────────────────────────────────────────
  const exportarPDF = async () => {
    try {
      await generarPDF({
        paciente, expedienteId, consulta, serviciosSeleccionados, total, catalogo,
        nombreClinica: tipo === 'clinica' ? user?.nombre : user?.clinica_nombre,
      });
    } catch {
      setMensaje({ tipo: 'error', texto: 'No se pudo generar el PDF. Inténtalo de nuevo.' });
    }
  };

  // ── Render ─────────────────────────────────────────────────
  if (loadingData) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-violet-600" />
      </div>
    );
  }

  return (
    <div>
      {/* ── Back ── */}
      <button
        onClick={() => navigate(`/expediente/${pacienteId}`)}
        className="back-link mb-4"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Volver al expediente
      </button>

      <PageHeader
        title="Recibo de servicios"
        subtitle={`Expediente ${expedienteId} de ${paciente?.nombre || 'paciente'}`}
        action={<button onClick={exportarPDF} className="btn-secondary">Descargar PDF</button>}
      />

      {/* ── Mensaje de estado ── */}
      {mensaje && (
        <div
          className={`mb-4 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2 ${
            mensaje.tipo === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
              : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'
          }`}
        >
          {mensaje.texto}
        </div>
      )}

      {/* ── Layout de dos columnas ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">

        {/* ════════════════════════════════════════════════════
            COLUMNA IZQUIERDA — Checklist de servicios
        ════════════════════════════════════════════════════ */}
        <div className="space-y-4">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-200">
            Selecciona los servicios
          </h2>

          {loadingCatalogo ? (
            <div className="flex items-center justify-center py-10">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-violet-600" />
            </div>
          ) : errorCatalogo ? (
            <div className="px-4 py-3 rounded-xl text-sm font-medium bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800">
              {errorCatalogo}
            </div>
          ) : catalogo.length === 0 ? (
            <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-6">
              No hay servicios en el catálogo.
            </p>
          ) : null}

          {catalogo.map((cat) => (
            <div
              key={cat.categoria}
              className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm"
            >
              {/* Cabecera de categoría */}
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-700/50 border-b border-slate-200 dark:border-slate-700">
                <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {cat.categoria}
                </h3>
              </div>

              {/* Servicios */}
              <ul className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {cat.servicios.map((srv) => (
                  <li key={srv.id}>
                    <label className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                      <input
                        type="checkbox"
                        checked={!!seleccionados[srv.id]}
                        onChange={() => toggleServicio(srv.id)}
                        className="w-4 h-4 rounded accent-violet-600 cursor-pointer flex-shrink-0"
                      />
                      <span className="flex-1 text-sm text-slate-700 dark:text-slate-300">
                        {srv.nombre}
                        {srv.producto_id && (
                          <span className="ml-2 text-xs text-slate-400 dark:text-slate-500">
                            · {srv.stock} {srv.unidad || 'uds'} en stock
                          </span>
                        )}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {fmt(srv.precio)}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* ════════════════════════════════════════════════════
            COLUMNA DERECHA — Resumen del recibo
        ════════════════════════════════════════════════════ */}
        <div className="xl:sticky xl:top-6 self-start space-y-4">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-200">
            Resumen del recibo
          </h2>

          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">

            {/* ── Datos del paciente ── */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700">
              <div className="flex items-center gap-3 mb-3">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white text-sm">
                    {paciente?.nombre || '—'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tutor: {paciente?.tutor || '—'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <span className="text-slate-400 dark:text-slate-500 font-semibold">Especie</span>
                  <p className="text-slate-700 dark:text-slate-300 font-medium">{paciente?.especie || '—'}</p>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 font-semibold">Raza</span>
                  <p className="text-slate-700 dark:text-slate-300 font-medium">{paciente?.raza || '—'}</p>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 font-semibold">Peso</span>
                  <p className="text-slate-700 dark:text-slate-300 font-medium">
                    {paciente?.peso ? `${paciente.peso} kg` : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 font-semibold">Edad</span>
                  <p className="text-slate-700 dark:text-slate-300 font-medium">
                    {paciente?.edad ? `${paciente.edad}` : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 font-semibold">Fecha</span>
                  <p className="text-slate-700 dark:text-slate-300 font-medium">{hoy()}</p>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 font-semibold">Expediente</span>
                  <p className="text-slate-700 dark:text-slate-300 font-medium">#{expedienteId}</p>
                </div>
              </div>

              {/* Motivo de consulta */}
              {consulta?.motivo_consulta && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                  <span className="text-xs text-slate-400 dark:text-slate-500 font-semibold">
                    Motivo de consulta
                  </span>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                    {consulta.motivo_consulta}
                  </p>
                </div>
              )}
            </div>

            {/* ── Lista de servicios seleccionados ── */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700 min-h-[120px]">
              {serviciosSeleccionados.length === 0 ? (
                <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-4">
                  Sin servicios seleccionados
                </p>
              ) : (
                <ul className="space-y-2">
                  {serviciosSeleccionados.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2">
                      <span className="text-sm text-slate-700 dark:text-slate-300 flex-1 leading-tight">
                        {s.nombre}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums flex-shrink-0">
                        {fmt(s.precio)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* ── Subtotal ── */}
            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
              <span className="text-sm text-slate-500 dark:text-slate-400">
                Subtotal ({serviciosSeleccionados.length} servicio{serviciosSeleccionados.length !== 1 ? 's' : ''})
              </span>
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                {fmt(total)}
              </span>
            </div>

            {/* ── TOTAL A COBRAR ── */}
            <div className="px-5 py-5 bg-violet-50 dark:bg-violet-900/20">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-violet-700 dark:text-violet-300">
                  Total a cobrar
                </span>
                <span className="text-3xl font-extrabold text-violet-700 dark:text-violet-300 tabular-nums">
                  {fmt(total)}
                </span>
              </div>
            </div>

            {/* ── Botones ── */}
            <div className="px-5 py-4 flex flex-col sm:flex-row gap-3">
              <button
                onClick={guardarBorrador}
                disabled={guardando || finalizando}
                className="btn-secondary flex-1"
              >
                {guardando ? (
                  <>
                    <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-slate-500" />
                    Guardando…
                  </>
                ) : (
                  <>Guardar borrador</>
                )}
              </button>

              <button
                onClick={finalizarRecibo}
                disabled={guardando || finalizando || serviciosSeleccionados.length === 0}
                className="btn-primary flex-1"
              >
                {finalizando ? (
                  <>
                    <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                    Finalizando…
                  </>
                ) : (
                  <>Finalizar recibo</>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
