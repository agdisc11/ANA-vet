const PDFDocument = require('pdfkit');
const path = require('path');

/**
 * Sistema de documentos PDF de Vai-Vet (pdfkit).
 *
 * Mismo lenguaje visual que la app ("Ficha clínica"): papel blanco, líneas
 * finas, tinta casi negra y el color solo para estados. Cada documento lleva
 * el nombre de la clínica que lo emite, no el de la plataforma.
 *
 * Sin SQL ni reglas de negocio: recibe datos ya consultados.
 * (SRP: la única razón de cambio de este archivo es el diseño del documento.)
 */

const LOGO_PATH = path.join(__dirname, '../assets/logo_pdf.png');

const C = {
  tinta: '#1F1E1C',
  secundario: '#48453F',
  apagado: '#7B776F',
  linea: '#E3E1DC',
  lineaSuave: '#EFEEEB',
  papel: '#F7F7F5',
  marca: '#714B37',
  info: '#31476F',
  ok: '#285637',
  espera: '#774F1A',
  alerta: '#852D25',
  salvia: '#38534C',
};

const PAGINA = 'LETTER'; // 612 × 792 pt — el tamaño de impresión habitual en México
const M = { izq: 50, der: 50, arriba: 50, abajo: 64 };
const ANCHO = 612 - M.izq - M.der; // 512 pt

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const aFecha = (v) => {
  if (v == null || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  return isNaN(d.getTime()) ? null : d;
};

/** "15 sep 2026" — legible y sin ambigüedad día/mes. */
const fmtDate = (v) => {
  const d = aFecha(v);
  return d ? `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}` : '—';
};

const fmtFechaLarga = (d = new Date()) => `${d.getDate()} de ${MESES_LARGOS[d.getMonth()]} de ${d.getFullYear()}`;
const fmtHora = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Edad legible a partir de la fecha de nacimiento: "3 años", "2 años 4 meses", "7 meses". */
const fmtEdad = (nacimiento) => {
  const n = aFecha(nacimiento);
  if (!n) return '—';
  const hoy = new Date();
  let anios = hoy.getFullYear() - n.getFullYear();
  let meses = hoy.getMonth() - n.getMonth();
  if (hoy.getDate() < n.getDate()) meses -= 1;
  if (meses < 0) { anios -= 1; meses += 12; }
  if (anios <= 0) return meses <= 0 ? 'Menos de 1 mes' : `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  const a = `${anios} ${anios === 1 ? 'año' : 'años'}`;
  return meses > 0 && anios < 3 ? `${a} ${meses} ${meses === 1 ? 'mes' : 'meses'}` : a;
};

const nombreCompleto = (...partes) => partes.filter((p) => p && String(p).trim()).join(' ').trim() || '—';

const ESTADOS = {
  programado: ['Programado', C.info],
  en_proceso: ['En proceso', C.espera],
  recuperacion: ['Recuperación', C.salvia],
  alta: ['Alta', C.ok],
  cancelado: ['Cancelado', C.apagado],
};
const estado = (e) => {
  const [text, color] = ESTADOS[e] || [e ? String(e) : '—', C.secundario];
  return { text, color, bold: true };
};

// Helvetica (WinAnsi) no tiene algunos símbolos clínicos: se sustituyen por
// equivalentes legibles en vez de imprimir cuadros vacíos.
const SUSTITUTOS = { '≥': '>=', '≤': '<=', '⁺': '+', '⁻': '-', '→': '->', '×': 'x', '₃': '3', '₂': '2', '…': '...' };
const limpiar = (v) => {
  if (v == null) return '';
  return String(v).replace(/[≥≤⁺⁻→×₃₂…]/g, (ch) => SUSTITUTOS[ch] ?? '').replace(/\r/g, '');
};

/**
 * Documento con encabezado de clínica, encabezado corto en páginas
 * siguientes y pie "Página X de Y". Se escribe de arriba hacia abajo.
 */
class DocumentoPdf {
  constructor(res, { filename, titulo, subtitulo, clinica }) {
    this.titulo = titulo;
    this.clinica = clinica || {};
    this.generado = new Date();
    this.doc = new PDFDocument({
      size: PAGINA,
      margins: { top: M.arriba, bottom: M.abajo, left: M.izq, right: M.der },
      bufferPages: true,
      info: { Title: titulo, Author: this.clinica.nombre || 'Vai-Vet', Creator: 'Vai-Vet' },
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    this.doc.on('error', (err) => {
      console.error('[reports] Error de stream PDF:', err.message);
      if (!res.headersSent) res.status(500).json({ error: 'No se pudo generar el PDF' });
      else res.end();
    });
    this.doc.pipe(res);
    this.doc.on('pageAdded', () => this.#encabezadoCorto());
    this.#encabezado(subtitulo);
  }

  get limite() { return this.doc.page.height - M.abajo; }

  /** Salta de página si no caben `alto` puntos. */
  asegurar(alto) {
    if (this.doc.y + alto > this.limite) this.doc.addPage();
  }

  #texto(s, x, y, opts = {}, { size = 10, font = 'Helvetica', color = C.tinta } = {}) {
    this.doc.font(font).fontSize(size).fillColor(color).text(limpiar(s), x, y, opts);
  }

  #alto(s, width, size = 10, font = 'Helvetica', extra = {}) {
    return this.doc.font(font).fontSize(size).heightOfString(limpiar(s) || ' ', { width, ...extra });
  }

  #linea(y, x0 = M.izq, x1 = M.izq + ANCHO, color = C.linea, w = 0.75) {
    this.doc.save().moveTo(x0, y).lineTo(x1, y).lineWidth(w).strokeColor(color).stroke().restore();
  }

  #encabezado(subtitulo) {
    const d = this.doc;
    try { d.image(LOGO_PATH, M.izq, 44, { fit: [46, 40], align: 'center', valign: 'bottom' }); } catch { /* sin logo */ }
    const x = M.izq + 58;
    this.#texto(this.clinica.nombre || 'Clínica veterinaria', x, 50, { width: ANCHO - 58, lineBreak: false, ellipsis: true }, { size: 14, font: 'Helvetica-Bold' });
    const contacto = [this.clinica.telefono && `Tel. ${this.clinica.telefono}`, this.clinica.direccion, this.clinica.email].filter(Boolean);
    if (contacto.length) {
      this.#texto(contacto.join('     '), x, 70, { width: ANCHO - 58, lineBreak: false, ellipsis: true }, { size: 8.5, color: C.apagado });
    }
    this.#linea(98);
    this.#texto(this.titulo, M.izq, 116, { width: ANCHO }, { size: 20, font: 'Helvetica-Bold' });
    const sub = subtitulo || `Generado el ${fmtFechaLarga(this.generado)} a las ${fmtHora(this.generado)}`;
    this.#texto(sub, M.izq, d.y + 4, { width: ANCHO }, { size: 9.5, color: C.apagado });
    d.x = M.izq;
    d.y += 22;
  }

  #encabezadoCorto() {
    const d = this.doc;
    const y = 34;
    this.#texto(this.clinica.nombre || '', M.izq, y, { width: ANCHO / 2, lineBreak: false, ellipsis: true }, { size: 8.5, font: 'Helvetica-Bold', color: C.secundario });
    this.#texto(this.titulo, M.izq + ANCHO / 2, y, { width: ANCHO / 2, align: 'right', lineBreak: false, ellipsis: true }, { size: 8.5, color: C.apagado });
    this.#linea(50);
    d.x = M.izq;
    d.y = 66;
  }

  #pies() {
    const d = this.doc;
    const { start, count } = d.bufferedPageRange();
    for (let i = start; i < start + count; i += 1) {
      d.switchToPage(i);
      const margenOriginal = d.page.margins.bottom;
      d.page.margins.bottom = 0; // escribir en la zona del pie sin provocar otra página
      const y = d.page.height - 40;
      this.#linea(y - 8, M.izq, M.izq + ANCHO, C.lineaSuave);
      this.#texto(`Generado con Vai-Vet el ${fmtFechaLarga(this.generado)}`, M.izq, y, { width: ANCHO / 2, lineBreak: false }, { size: 7.5, color: C.apagado });
      this.#texto(`Página ${i - start + 1} de ${count}`, M.izq + ANCHO / 2, y, { width: ANCHO / 2, align: 'right', lineBreak: false }, { size: 7.5, color: C.apagado });
      d.page.margins.bottom = margenOriginal;
    }
  }

  /** Título de sección con su detalle opcional a la derecha. */
  seccion(titulo, detalle) {
    this.asegurar(64);
    const y = this.doc.y + 6;
    this.#texto(titulo, M.izq, y, { width: ANCHO * 0.65, lineBreak: false }, { size: 12, font: 'Helvetica-Bold' });
    if (detalle) this.#texto(detalle, M.izq + ANCHO * 0.5, y + 2.5, { width: ANCHO * 0.5, align: 'right', lineBreak: false }, { size: 8.5, color: C.apagado });
    this.doc.x = M.izq;
    this.doc.y = y + 22;
    return this;
  }

  /** Párrafo de texto corrido. */
  parrafo(texto, { color = C.secundario, size = 9.5 } = {}) {
    const h = this.#alto(texto, ANCHO, size, 'Helvetica', { lineGap: 2 });
    this.asegurar(h + 4);
    this.#texto(texto, M.izq, this.doc.y, { width: ANCHO, lineGap: 2 }, { size, color });
    this.doc.x = M.izq;
    this.doc.y += 6;
    return this;
  }

  /** Ficha de datos (etiqueta arriba, valor abajo) en una caja de líneas finas. */
  datos(items, columnas = 3) {
    const lista = items.filter(([, v]) => v != null && String(v).trim() !== '' && v !== '—');
    if (!lista.length) return this;
    const pad = 14;
    const gap = 16;
    const colW = (ANCHO - pad * 2 - gap * (columnas - 1)) / columnas;
    const filas = [];
    for (let i = 0; i < lista.length; i += columnas) filas.push(lista.slice(i, i + columnas));
    const altos = filas.map((f) => Math.max(...f.map(([, v]) => this.#alto(v, colW, 10.5, 'Helvetica-Bold'))) + 13);
    const total = altos.reduce((a, b) => a + b, 0) + (filas.length - 1) * 12 + pad * 2;
    this.asegurar(total);
    const y0 = this.doc.y;
    this.doc.save().roundedRect(M.izq, y0, ANCHO, total, 4).lineWidth(0.75).strokeColor(C.linea).stroke().restore();
    let y = y0 + pad;
    filas.forEach((f, fi) => {
      f.forEach(([k, v], ci) => {
        const x = M.izq + pad + ci * (colW + gap);
        this.#texto(k, x, y, { width: colW, lineBreak: false }, { size: 7.5, color: C.apagado });
        this.#texto(v, x, y + 11, { width: colW }, { size: 10.5, font: 'Helvetica-Bold' });
      });
      y += altos[fi] + 12;
    });
    this.doc.x = M.izq;
    this.doc.y = y0 + total + 18;
    return this;
  }

  /** Cifras grandes en una rejilla (resumen general). */
  cifras(items, columnas = 3) {
    const celdaW = ANCHO / columnas;
    const celdaH = 64;
    const filas = Math.ceil(items.length / columnas);
    this.asegurar(filas * celdaH);
    const y0 = this.doc.y;
    this.doc.save().roundedRect(M.izq, y0, ANCHO, filas * celdaH, 4).lineWidth(0.75).strokeColor(C.linea).stroke().restore();
    items.forEach(([k, v, color], i) => {
      const fx = i % columnas;
      const fy = Math.floor(i / columnas);
      const x = M.izq + fx * celdaW;
      const y = y0 + fy * celdaH;
      if (fx > 0) this.doc.save().moveTo(x, y + 12).lineTo(x, y + celdaH - 12).lineWidth(0.75).strokeColor(C.lineaSuave).stroke().restore();
      if (fy > 0) this.#linea(y, x + 12, x + celdaW - 12, C.lineaSuave);
      this.#texto(k, x + 16, y + 13, { width: celdaW - 32, lineBreak: false }, { size: 8.5, color: C.apagado });
      this.#texto(String(v ?? 0), x + 16, y + 28, { width: celdaW - 32, lineBreak: false }, { size: 22, font: 'Helvetica-Bold', color: color || C.tinta });
    });
    this.doc.x = M.izq;
    this.doc.y = y0 + filas * celdaH + 20;
    return this;
  }

  /**
   * Tabla con filas de alto variable (el texto se ajusta, nunca se corta)
   * y encabezado repetido en cada página.
   * columns: [{ h, w (fracción del ancho), align }]
   * celdas: texto o { text, color, bold }
   */
  tabla(columns, rows, { vacio = 'No hay registros.' } = {}) {
    const anchos = columns.map((c) => c.w * ANCHO);
    const padX = 6;
    const padY = 6;

    const dibujarEncabezado = () => {
      const h = 22;
      const y = this.doc.y;
      this.doc.save().rect(M.izq, y, ANCHO, h).fill(C.papel).restore();
      let x = M.izq;
      columns.forEach((c, i) => {
        this.#texto(c.h, x + padX, y + 7.5, { width: anchos[i] - padX * 2, align: c.align || 'left', lineBreak: false, ellipsis: true }, { size: 8, font: 'Helvetica-Bold', color: C.apagado });
        x += anchos[i];
      });
      this.#linea(y + h);
      this.doc.y = y + h;
    };

    this.asegurar(22 + 30);
    dibujarEncabezado();

    if (!rows.length) {
      this.#texto(vacio, M.izq + padX, this.doc.y + 10, { width: ANCHO - padX * 2 }, { size: 9.5, color: C.apagado });
      this.doc.x = M.izq;
      this.doc.y += 18;
      return this;
    }

    rows.forEach((row) => {
      const celdas = row.map((c) => (c && typeof c === 'object' ? c : { text: c }));
      const alto = Math.max(...celdas.map((c, i) => this.#alto(c.text ?? '—', anchos[i] - padX * 2, 9.5, c.bold ? 'Helvetica-Bold' : 'Helvetica'))) + padY * 2;
      if (this.doc.y + alto > this.limite) {
        this.doc.addPage();
        dibujarEncabezado();
      }
      const y = this.doc.y;
      let x = M.izq;
      celdas.forEach((c, i) => {
        const vacia = c.text == null || String(c.text).trim() === '';
        const valor = vacia ? '—' : c.text;
        this.#texto(valor, x + padX, y + padY, { width: anchos[i] - padX * 2, align: columns[i].align || 'left' }, {
          size: 9.5, font: c.bold ? 'Helvetica-Bold' : 'Helvetica', color: vacia || valor === '—' ? C.apagado : (c.color || C.tinta),
        });
        x += anchos[i];
      });
      this.#linea(y + alto, M.izq, M.izq + ANCHO, C.lineaSuave, 0.5);
      this.doc.y = y + alto;
    });
    this.doc.x = M.izq;
    this.doc.y += 14;
    return this;
  }

  /**
   * Nota clínica: fecha y responsable arriba, luego cada campo con su
   * etiqueta. Solo se imprimen los campos con contenido.
   */
  nota(titulo, responsable, campos) {
    const lista = campos.filter(([, v]) => v != null && String(v).trim() !== '');
    const etiquetaW = 112;
    const primero = lista[0] ? this.#alto(lista[0][1], ANCHO - etiquetaW, 9.5) : 0;
    this.asegurar(30 + primero);
    const y = this.doc.y;
    this.#texto(titulo, M.izq, y, { width: ANCHO * 0.6, lineBreak: false }, { size: 10.5, font: 'Helvetica-Bold' });
    if (responsable) this.#texto(responsable, M.izq + ANCHO * 0.4, y + 1.5, { width: ANCHO * 0.6, align: 'right', lineBreak: false }, { size: 8.5, color: C.apagado });
    this.doc.y = y + 19;
    lista.forEach(([k, v]) => {
      const h = this.#alto(v, ANCHO - etiquetaW, 9.5, 'Helvetica', { lineGap: 1.5 });
      this.asegurar(h + 6);
      const yy = this.doc.y;
      this.#texto(k, M.izq, yy + 1, { width: etiquetaW - 12 }, { size: 8, color: C.apagado });
      this.#texto(v, M.izq + etiquetaW, yy, { width: ANCHO - etiquetaW, lineGap: 1.5 }, { size: 9.5, color: C.tinta });
      this.doc.y = yy + Math.max(h, 11) + 6;
    });
    this.doc.y += 4;
    this.#linea(this.doc.y, M.izq, M.izq + ANCHO, C.lineaSuave);
    this.doc.x = M.izq;
    this.doc.y += 14;
    return this;
  }

  terminar() {
    try { this.#pies(); } finally { this.doc.end(); }
  }
}

/** Nombre de archivo seguro y fechado: vaivet_pacientes_2026-11-29.pdf */
const nombreArchivo = (tipo, extra) => {
  const d = new Date();
  const fecha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const limpio = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').toLowerCase();
  return `vaivet_${limpio(tipo)}${extra ? `_${limpio(extra)}` : ''}_${fecha}.pdf`;
};

module.exports = {
  DocumentoPdf, nombreArchivo, fmtDate, fmtEdad, fmtFechaLarga, nombreCompleto, estado, C,
};
