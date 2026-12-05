import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import API from '../api';
import logoPdf from '../assets/logo_pdf.jpg';

// ─────────────────────────────────────────────────────────────
// Documentos PDF generados en el navegador (recibo, carnet).
// Mismo diseño que los reportes del backend (pdf/ReportePdf.js):
// membrete con el perrito, fecha de emisión a la derecha, línea cacao,
// secciones con acento, tablas con filas alternadas y "Página X de Y".
// Unidades en puntos y tamaño carta para que ambos lados coincidan.
// ─────────────────────────────────────────────────────────────

export const C = {
  tinta: [31, 30, 28],
  secundario: [72, 69, 63],
  apagado: [123, 119, 111],
  linea: [227, 222, 216],
  lineaSuave: [238, 234, 229],
  papel: [248, 246, 243],
  marca: [113, 75, 55],
  marcaClara: [243, 236, 230],
  alerta: [154, 47, 37],
};

const M = 48;
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fechaLarga = (d = new Date()) => `${d.getDate()} de ${MESES_LARGOS[d.getMonth()]} de ${d.getFullYear()}`;
export const hora = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const dinero = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(n) || 0);

let logoCache = null;
async function cargarLogo() {
  if (logoCache) return logoCache;
  try {
    const blob = await (await fetch(logoPdf)).blob();
    logoCache = await new Promise((ok, mal) => {
      const r = new FileReader();
      r.onload = () => ok(r.result);
      r.onerror = mal;
      r.readAsDataURL(blob);
    });
  } catch {
    logoCache = null;
  }
  return logoCache;
}

/**
 * Nombre y contacto de la clínica de la sesión. Sin caché: una sola
 * petición por documento y nunca el membrete de otra sesión.
 */
export async function obtenerMembrete(nombreRespaldo) {
  try {
    const { data } = await API.get('/clinicas/membrete');
    return data;
  } catch {
    return { nombre: nombreRespaldo || 'Clínica veterinaria' };
  }
}

/** Nombre de archivo: vaivet_recibo_firulais_2026-11-29.pdf */
export function nombreArchivo(tipo, extra) {
  const d = new Date();
  const f = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const limpio = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').toLowerCase();
  return `vaivet_${limpio(tipo)}${extra ? `_${limpio(extra)}` : ''}_${f}.pdf`;
}

/**
 * Crea el documento con membrete y título. Devuelve helpers que escriben
 * de arriba hacia abajo y un `guardar(nombre)` que estampa los pies.
 */
export async function crearDocumento({ titulo, subtitulo, membrete }) {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const ANCHO = W - M * 2;
  const LIMITE = H - 70;
  const generado = new Date();
  const logo = await cargarLogo();
  doc.setProperties({ title: titulo, author: membrete?.nombre || 'Vai-Vet', creator: 'Vai-Vet' });

  const color = (c) => doc.setTextColor(...c);
  const texto = (s, x, y, { size = 10, bold = false, c = C.tinta, ...opts } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    color(c);
    doc.text(String(s ?? ''), x, y, opts);
  };
  const linea = (y, x0 = M, x1 = M + ANCHO, c = C.linea, w = 0.75) => {
    doc.setDrawColor(...c);
    doc.setLineWidth(w);
    doc.line(x0, y, x1, y);
  };

  // ── Membrete ──
  if (logo) {
    try { doc.addImage(logo, 'JPEG', M, 42, 60, 50); } catch { /* sin logo */ }
  }
  const xMembrete = M + 72;
  const anchoMembrete = ANCHO - 72 - 150;
  const recortar = (str, size, ancho, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    let r = String(str);
    if (doc.getTextWidth(r) <= ancho) return r;
    while (doc.getTextWidth(`${r}…`) > ancho && r.length > 4) r = r.slice(0, -1);
    return `${r.trimEnd()}…`;
  };
  texto(recortar(membrete?.nombre || 'Clínica veterinaria', 15, anchoMembrete, true), xMembrete, 60, { size: 15, bold: true });
  const contacto = [membrete?.telefono && `Tel. ${membrete.telefono}`, membrete?.email].filter(Boolean).join('    ');
  if (contacto) texto(recortar(contacto, 8.5, anchoMembrete), xMembrete, 76, { size: 8.5, c: C.secundario });
  if (membrete?.direccion) texto(recortar(membrete.direccion, 8.5, anchoMembrete), xMembrete, 88, { size: 8.5, c: C.apagado });
  // Fecha de emisión a la derecha
  texto('Fecha de emisión', M + ANCHO, 54, { size: 7.5, c: C.apagado, align: 'right' });
  texto(fechaLarga(generado), M + ANCHO, 66, { size: 9.5, bold: true, align: 'right' });
  texto(`${hora(generado)} h`, M + ANCHO, 79, { size: 8.5, c: C.secundario, align: 'right' });
  // Línea de marca
  doc.setFillColor(...C.marca);
  doc.rect(M, 102, ANCHO, 2.2, 'F');

  texto(titulo, M, 140, { size: 22, bold: true });
  let yTitulo = 140;
  if (subtitulo) {
    doc.setFontSize(10);
    const lineas = doc.splitTextToSize(String(subtitulo), ANCHO);
    texto(lineas, M, 160, { size: 10, c: C.secundario, lineHeightFactor: 1.3 });
    yTitulo = 160 + (lineas.length - 1) * 13;
  }

  const st = { y: yTitulo + 26 };

  const encabezadoCorto = () => {
    if (logo) {
      try { doc.addImage(logo, 'JPEG', M, 26, 24, 20); } catch { /* sin logo */ }
    }
    texto(membrete?.nombre || '', M + 30, 40, { size: 8.5, bold: true, c: C.secundario });
    texto(titulo, M + ANCHO, 40, { size: 8.5, c: C.apagado, align: 'right' });
    doc.setFillColor(...C.marca);
    doc.rect(M, 52, ANCHO, 1.2, 'F');
  };
  const nuevaPagina = () => {
    doc.addPage();
    encabezadoCorto();
    st.y = 72;
  };
  const asegurar = (alto) => { if (st.y + alto > LIMITE) nuevaPagina(); };

  const api = {
    doc, ANCHO, M,
    get y() { return st.y; },
    set y(v) { st.y = v; },
    asegurar,
    texto,
    linea,

    seccion(t, detalle) {
      asegurar(64);
      const y = st.y + 8;
      doc.setFillColor(...C.marca);
      doc.rect(M, y + 1, 3, 13, 'F');
      texto(t, M + 10, y + 12, { size: 12.5, bold: true });
      if (detalle) texto(detalle, M + ANCHO, y + 12, { size: 8.5, c: C.apagado, align: 'right' });
      linea(y + 21, M, M + ANCHO, C.lineaSuave);
      st.y = y + 31;
    },

    parrafo(s, { size = 9.5, c = C.secundario } = {}) {
      doc.setFontSize(size);
      const lineas = doc.splitTextToSize(String(s), ANCHO);
      asegurar(lineas.length * size * 1.35 + 6);
      texto(lineas, M, st.y + size, { size, c, lineHeightFactor: 1.35 });
      st.y += lineas.length * size * 1.35 + 8;
    },

    /** Ficha etiqueta/valor en caja de líneas finas. */
    datos(items, columnas = 3) {
      const lista = items.filter(([, v]) => v != null && String(v).trim() !== '' && v !== '—');
      if (!lista.length) return;
      const pad = 14;
      const gap = 16;
      const colW = (ANCHO - pad * 2 - gap * (columnas - 1)) / columnas;
      const filas = [];
      for (let i = 0; i < lista.length; i += columnas) filas.push(lista.slice(i, i + columnas));
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      const altos = filas.map((f) => Math.max(...f.map(([, v]) => doc.splitTextToSize(String(v), colW).length * 13)) + 12);
      const total = altos.reduce((a, b) => a + b, 0) + (filas.length - 1) * 12 + pad * 2;
      asegurar(total);
      doc.setFillColor(...C.papel);
      doc.roundedRect(M, st.y, ANCHO, total, 6, 6, 'F');
      let y = st.y + pad;
      filas.forEach((f, fi) => {
        f.forEach(([k, v], ci) => {
          const x = M + pad + ci * (colW + gap);
          texto(k, x, y + 7, { size: 7.5, c: C.apagado });
          texto(doc.splitTextToSize(String(v), colW), x, y + 20, { size: 10, bold: true, lineHeightFactor: 1.2 });
        });
        y += altos[fi] + 12;
      });
      st.y += total + 18;
    },

    /** Tabla con el estilo de los reportes (encabezado cacao claro, filas alternadas). */
    tabla(head, body, opciones = {}) {
      asegurar(60);
      autoTable(doc, {
        startY: st.y,
        margin: { left: M, right: M, top: 72, bottom: 70 },
        head: [head],
        body,
        theme: 'plain',
        styles: { font: 'helvetica', fontSize: 9.5, textColor: C.tinta, cellPadding: { top: 7, bottom: 7, left: 7, right: 7 }, lineColor: C.lineaSuave, lineWidth: { bottom: 0.5 } },
        headStyles: { fillColor: C.marcaClara, textColor: C.marca, fontStyle: 'bold', fontSize: 8, lineWidth: 0 },
        alternateRowStyles: { fillColor: C.papel },
        didDrawPage: (data) => {
          if (data.pageNumber > 1) encabezadoCorto();
        },
        ...opciones,
      });
      st.y = doc.lastAutoTable.finalY + 16;
    },

    /** Líneas de firma. */
    firmas(etiquetas) {
      asegurar(64); // líneas a 44 pt + etiqueta: caben 64 pt antes del pie
      const y = st.y + 44;
      const w = (ANCHO - 40 * (etiquetas.length - 1)) / etiquetas.length;
      etiquetas.forEach((e, i) => {
        const x = M + i * (w + 40);
        linea(y, x, x + w, C.secundario, 0.75);
        texto(e, x + w / 2, y + 14, { size: 8.5, c: C.apagado, align: 'center' });
      });
      st.y = y + 30;
    },

    /** Estampa "Página X de Y" en todas las hojas y descarga el archivo. */
    guardar(nombre) {
      const n = doc.getNumberOfPages();
      for (let i = 1; i <= n; i += 1) {
        doc.setPage(i);
        linea(H - 53, M, M + ANCHO, C.linea, 0.6);
        texto(`${membrete?.nombre || 'Vai-Vet'}  |  ${titulo}`, M, H - 38, { size: 7.5, c: C.secundario });
        texto(`Generado con Vai-Vet el ${fechaLarga(generado)} a las ${hora(generado)}`, M, H - 27, { size: 7, c: C.apagado });
        texto(`Página ${i} de ${n}`, M + ANCHO, H - 33, { size: 8, bold: true, c: C.secundario, align: 'right' });
      }
      doc.save(nombre);
    },
  };
  return api;
}
