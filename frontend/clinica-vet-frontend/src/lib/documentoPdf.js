import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import API from '../api';
import logoPdf from '../assets/logo_pdf.jpg';

// ─────────────────────────────────────────────────────────────
// Documentos PDF generados en el navegador (recibo, carnet).
// Mismo diseño que los reportes del backend (pdf/ReportePdf.js):
// membrete de la clínica, título, líneas finas y "Página X de Y".
// Unidades en puntos y tamaño carta para que ambos lados coincidan.
// ─────────────────────────────────────────────────────────────

export const C = {
  tinta: [31, 30, 28],
  secundario: [72, 69, 63],
  apagado: [123, 119, 111],
  linea: [227, 225, 220],
  lineaSuave: [239, 238, 235],
  papel: [247, 247, 245],
  marca: [113, 75, 55],
  alerta: [133, 45, 37],
};

const M = 50;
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
  const LIMITE = H - 64;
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
    try { doc.addImage(logo, 'JPEG', M, 46, 46, 38); } catch { /* sin logo */ }
  }
  texto(membrete?.nombre || 'Clínica veterinaria', M + 58, 62, { size: 14, bold: true });
  const contacto = [membrete?.telefono && `Tel. ${membrete.telefono}`, membrete?.direccion, membrete?.email].filter(Boolean).join('     ');
  if (contacto) {
    // medir con el mismo tamaño con el que se imprime; si no cabe, se recorta con '…'
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    let linea1 = contacto;
    while (doc.getTextWidth(linea1) > ANCHO - 58 && linea1.length > 4) linea1 = linea1.slice(0, -2);
    if (linea1 !== contacto) linea1 = linea1.trimEnd() + '…';
    texto(linea1, M + 58, 78, { size: 8.5, c: C.apagado });
  }
  linea(98);
  texto(titulo, M, 132, { size: 20, bold: true });
  texto(subtitulo || `Generado el ${fechaLarga(generado)} a las ${hora(generado)}`, M, 150, { size: 9.5, c: C.apagado });

  const st = { y: 176 };

  const nuevaPagina = () => {
    doc.addPage();
    texto(membrete?.nombre || '', M, 40, { size: 8.5, bold: true, c: C.secundario });
    texto(titulo, M + ANCHO, 40, { size: 8.5, c: C.apagado, align: 'right' });
    linea(50);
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
      asegurar(56);
      texto(t, M, st.y + 12, { size: 12, bold: true });
      if (detalle) texto(detalle, M + ANCHO, st.y + 12, { size: 8.5, c: C.apagado, align: 'right' });
      st.y += 26;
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
      doc.setDrawColor(...C.linea);
      doc.setLineWidth(0.75);
      doc.roundedRect(M, st.y, ANCHO, total, 4, 4, 'S');
      let y = st.y + pad;
      filas.forEach((f, fi) => {
        f.forEach(([k, v], ci) => {
          const x = M + pad + ci * (colW + gap);
          texto(k, x, y + 7, { size: 7.5, c: C.apagado });
          texto(doc.splitTextToSize(String(v), colW), x, y + 20, { size: 10.5, bold: true, lineHeightFactor: 1.2 });
        });
        y += altos[fi] + 12;
      });
      st.y += total + 18;
    },

    /** Tabla con el estilo de los reportes (encabezado en papel, líneas finas). */
    tabla(head, body, opciones = {}) {
      asegurar(60);
      autoTable(doc, {
        startY: st.y,
        margin: { left: M, right: M, top: 72, bottom: 64 },
        head: [head],
        body,
        theme: 'plain',
        styles: { font: 'helvetica', fontSize: 9.5, textColor: C.tinta, cellPadding: { top: 6, bottom: 6, left: 6, right: 6 }, lineColor: C.lineaSuave, lineWidth: { bottom: 0.5 } },
        headStyles: { fillColor: C.papel, textColor: C.apagado, fontStyle: 'bold', fontSize: 8, lineColor: C.linea, lineWidth: { bottom: 0.75 } },
        didDrawPage: (data) => {
          if (data.pageNumber > 1) {
            texto(membrete?.nombre || '', M, 40, { size: 8.5, bold: true, c: C.secundario });
            texto(titulo, M + ANCHO, 40, { size: 8.5, c: C.apagado, align: 'right' });
            linea(50);
          }
        },
        ...opciones,
      });
      st.y = doc.lastAutoTable.finalY + 16;
    },

    /** Líneas de firma. */
    firmas(etiquetas) {
      asegurar(90);
      const y = st.y + 48;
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
        linea(H - 48, M, M + ANCHO, C.lineaSuave);
        texto(`Generado con Vai-Vet el ${fechaLarga(generado)}`, M, H - 36, { size: 7.5, c: C.apagado });
        texto(`Página ${i} de ${n}`, M + ANCHO, H - 36, { size: 7.5, c: C.apagado, align: 'right' });
      }
      doc.save(nombre);
    },
  };
  return api;
}
