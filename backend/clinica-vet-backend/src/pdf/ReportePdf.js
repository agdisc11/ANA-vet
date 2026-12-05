const PDFDocument = require('pdfkit');
const path = require('path');

/**
 * Sistema de documentos PDF de Vai-Vet (pdfkit).
 *
 * Diseño de "documento clínico": encabezado con el perrito y los datos de
 * la clínica, una línea cacao que lo separa del contenido, un resumen con
 * lo importante arriba y el detalle completo abajo. El color se reserva
 * para lo que pide atención (vencido, internado, hallazgos).
 *
 * Sin SQL ni reglas de negocio: recibe datos ya consultados.
 * (SRP: la única razón de cambio de este archivo es el diseño del documento.)
 */

const LOGO_PATH = path.join(__dirname, '../assets/logo_pdf.png');

const C = {
  tinta: '#1F1E1C',
  secundario: '#48453F',
  apagado: '#7B776F',
  linea: '#E3DED8',
  lineaSuave: '#EEEAE5',
  papel: '#F8F6F3',
  marca: '#714B37',
  marcaClara: '#F3ECE6',
  info: '#31476F',
  ok: '#285637',
  espera: '#8A5A12',
  alerta: '#9A2F25',
  salvia: '#38534C',
};

/** Fondo suave para cada color de estado (pastillas y avisos). */
const FONDOS = {
  [C.info]: '#E9EEF6',
  [C.ok]: '#E6F0E8',
  [C.espera]: '#F7EEDF',
  [C.alerta]: '#F7E5E2',
  [C.salvia]: '#E5EDEA',
  [C.marca]: C.marcaClara,
  [C.apagado]: '#EFEDEA',
  [C.secundario]: '#EFEDEA',
  [C.tinta]: '#EFEDEA',
};
const fondo = (color) => FONDOS[color] || C.papel;

const PAGINA = 'LETTER'; // 612 × 792 pt — el tamaño de impresión habitual en México
const M = { izq: 48, der: 48, arriba: 48, abajo: 70 };
const ANCHO = 612 - M.izq - M.der; // 516 pt
const DER = M.izq + ANCHO;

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
/** Celda de estado: pastilla con color. */
const estado = (e) => {
  const [text, color] = ESTADOS[e] || [e ? String(e) : '—', C.secundario];
  return { text, color, pill: true };
};

// Helvetica (WinAnsi) no tiene algunos símbolos clínicos: se sustituyen por
// equivalentes legibles en vez de imprimir cuadros vacíos.
const SUSTITUTOS = { '≥': '>=', '≤': '<=', '⁺': '+', '⁻': '-', '→': '->', '×': 'x', '₃': '3', '₂': '2', '…': '...' };
const limpiar = (v) => {
  if (v == null) return '';
  return String(v).replace(/[≥≤⁺⁻→×₃₂…]/g, (ch) => SUSTITUTOS[ch] ?? '').replace(/\r/g, '');
};
const tieneTexto = (v) => v != null && String(v).trim() !== '' && v !== '—';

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

  // ── Primitivas ─────────────────────────────────────────────

  #texto(s, x, y, opts = {}, { size = 10, font = 'Helvetica', color = C.tinta } = {}) {
    this.doc.font(font).fontSize(size).fillColor(color).text(limpiar(s), x, y, opts);
  }

  #alto(s, width, size = 10, font = 'Helvetica', extra = {}) {
    return this.doc.font(font).fontSize(size).heightOfString(limpiar(s) || ' ', { width, ...extra });
  }

  #ancho(s, size = 10, font = 'Helvetica') {
    return this.doc.font(font).fontSize(size).widthOfString(limpiar(s));
  }

  #linea(y, x0 = M.izq, x1 = DER, color = C.linea, w = 0.75) {
    this.doc.save().moveTo(x0, y).lineTo(x1, y).lineWidth(w).strokeColor(color).stroke().restore();
  }

  #caja(x, y, w, h, { relleno, borde, radio = 6 } = {}) {
    const d = this.doc.save();
    d.roundedRect(x, y, w, h, radio);
    if (relleno && borde) d.lineWidth(0.75).fillAndStroke(relleno, borde);
    else if (relleno) d.fill(relleno);
    else if (borde) d.lineWidth(0.75).strokeColor(borde).stroke();
    d.restore();
  }

  /** Pastilla de color con texto; devuelve su ancho. */
  #pastilla(texto, x, y, color, { size = 8, alinear = 'left', anchoMax } = {}) {
    const t = limpiar(texto);
    // Si no cabe, se achica la letra en vez de partir la pastilla en dos líneas
    let s = size;
    while (anchoMax && s > 6.5 && this.#ancho(t, s, 'Helvetica-Bold') + 14 > anchoMax) s -= 0.5;
    const w = this.#ancho(t, s, 'Helvetica-Bold') + 14;
    const x0 = alinear === 'right' ? x - w : x;
    const h = size + 8;
    this.#caja(x0, y, w, h, { relleno: fondo(color), radio: h / 2 });
    this.#texto(t, x0 + 7, y + 4.2 + (size - s) / 2, { lineBreak: false }, { size: s, font: 'Helvetica-Bold', color });
    return w;
  }

  // ── Encabezados y pie ─────────────────────────────────────

  #encabezado(subtitulo) {
    const d = this.doc;
    try { d.image(LOGO_PATH, M.izq, 40, { fit: [60, 52], align: 'center', valign: 'center' }); } catch { /* sin logo */ }
    const x = M.izq + 72;
    const anchoNombre = ANCHO - 72 - 150;
    this.#texto(this.clinica.nombre || 'Clínica veterinaria', x, 46, { width: anchoNombre, lineBreak: false, ellipsis: true }, { size: 15, font: 'Helvetica-Bold' });
    const contacto1 = [this.clinica.telefono && `Tel. ${this.clinica.telefono}`, this.clinica.email].filter(Boolean).join('    ');
    if (contacto1) this.#texto(contacto1, x, 66, { width: anchoNombre, lineBreak: false, ellipsis: true }, { size: 8.5, color: C.secundario });
    if (this.clinica.direccion) this.#texto(this.clinica.direccion, x, 78, { width: anchoNombre, lineBreak: false, ellipsis: true }, { size: 8.5, color: C.apagado });

    // Bloque de emisión a la derecha
    const xr = DER - 150;
    this.#texto('Fecha de emisión', xr, 48, { width: 150, align: 'right', lineBreak: false }, { size: 7.5, color: C.apagado });
    this.#texto(fmtFechaLarga(this.generado), xr, 59, { width: 150, align: 'right', lineBreak: false }, { size: 9.5, font: 'Helvetica-Bold' });
    this.#texto(`${fmtHora(this.generado)} h`, xr, 72, { width: 150, align: 'right', lineBreak: false }, { size: 8.5, color: C.secundario });

    // Línea de marca
    d.save().rect(M.izq, 102, ANCHO, 2.2).fill(C.marca).restore();

    this.#texto(this.titulo, M.izq, 122, { width: ANCHO }, { size: 22, font: 'Helvetica-Bold' });
    if (subtitulo) this.#texto(subtitulo, M.izq, d.y + 3, { width: ANCHO }, { size: 10, color: C.secundario });
    d.x = M.izq;
    d.y += 20;
  }

  #encabezadoCorto() {
    const d = this.doc;
    try { d.image(LOGO_PATH, M.izq, 26, { fit: [24, 21], align: 'center', valign: 'center' }); } catch { /* sin logo */ }
    this.#texto(this.clinica.nombre || '', M.izq + 30, 33, { width: ANCHO / 2 - 30, lineBreak: false, ellipsis: true }, { size: 8.5, font: 'Helvetica-Bold', color: C.secundario });
    this.#texto(this.titulo, M.izq + ANCHO / 2, 33, { width: ANCHO / 2, align: 'right', lineBreak: false, ellipsis: true }, { size: 8.5, color: C.apagado });
    d.save().rect(M.izq, 52, ANCHO, 1.2).fill(C.marca).restore();
    d.x = M.izq;
    d.y = 70;
  }

  #pies() {
    const d = this.doc;
    const { start, count } = d.bufferedPageRange();
    for (let i = start; i < start + count; i += 1) {
      d.switchToPage(i);
      const margenOriginal = d.page.margins.bottom;
      d.page.margins.bottom = 0; // escribir en la zona del pie sin provocar otra página
      const y = d.page.height - 44;
      this.#linea(y - 9, M.izq, DER, C.linea, 0.6);
      this.#texto(`${this.clinica.nombre || 'Vai-Vet'}  |  ${this.titulo}`, M.izq, y, { width: ANCHO * 0.7, lineBreak: false, ellipsis: true }, { size: 7.5, color: C.secundario });
      this.#texto(`Generado con Vai-Vet el ${fmtFechaLarga(this.generado)} a las ${fmtHora(this.generado)}`, M.izq, y + 11, { width: ANCHO * 0.7, lineBreak: false }, { size: 7, color: C.apagado });
      this.#texto(`Página ${i - start + 1} de ${count}`, M.izq + ANCHO * 0.7, y + 4, { width: ANCHO * 0.3, align: 'right', lineBreak: false }, { size: 8, font: 'Helvetica-Bold', color: C.secundario });
      d.page.margins.bottom = margenOriginal;
    }
  }

  // ── Bloques de contenido ──────────────────────────────────

  /** Título de sección con línea fina y detalle opcional a la derecha. */
  seccion(titulo, detalle) {
    this.asegurar(70);
    const y = this.doc.y + 8;
    this.doc.save().rect(M.izq, y + 1, 3, 13).fill(C.marca).restore();
    this.#texto(titulo, M.izq + 10, y, { width: ANCHO * 0.65, lineBreak: false }, { size: 12.5, font: 'Helvetica-Bold' });
    if (detalle) this.#texto(detalle, M.izq + ANCHO * 0.5, y + 3, { width: ANCHO * 0.5, align: 'right', lineBreak: false }, { size: 8.5, color: C.apagado });
    this.#linea(y + 21, M.izq, DER, C.lineaSuave);
    this.doc.x = M.izq;
    this.doc.y = y + 31;
    return this;
  }

  /** Párrafo de texto corrido. */
  parrafo(texto, { color = C.secundario, size = 9.5 } = {}) {
    const h = this.#alto(texto, ANCHO, size, 'Helvetica', { lineGap: 2 });
    this.asegurar(h + 4);
    this.#texto(texto, M.izq, this.doc.y, { width: ANCHO, lineGap: 2 }, { size, color });
    this.doc.x = M.izq;
    this.doc.y += 8;
    return this;
  }

  /**
   * Fila de cifras clave al inicio del documento.
   * items: [{ valor, etiqueta, color? }] — con color, la caja se tiñe.
   */
  resumen(items, { columnas } = {}) {
    const lista = items.filter(Boolean);
    if (!lista.length) return this;
    const cols = columnas || Math.min(lista.length, 4);
    const gap = 10;
    const w = (ANCHO - gap * (cols - 1)) / cols;
    const h = 56;
    const filas = Math.ceil(lista.length / cols);
    this.asegurar(filas * (h + gap));
    const y0 = this.doc.y;
    lista.forEach((it, i) => {
      const x = M.izq + (i % cols) * (w + gap);
      const y = y0 + Math.floor(i / cols) * (h + gap);
      const color = it.color || null;
      this.#caja(x, y, w, h, color ? { relleno: fondo(color) } : { relleno: C.papel });
      this.#texto(String(it.valor ?? 0), x + 14, y + 10, { width: w - 28, lineBreak: false }, { size: 20, font: 'Helvetica-Bold', color: color || C.tinta });
      this.#texto(it.etiqueta, x + 14, y + 36, { width: w - 28, lineBreak: false, ellipsis: true }, { size: 8.5, color: color || C.secundario });
    });
    this.doc.x = M.izq;
    this.doc.y = y0 + filas * (h + gap) + 8;
    return this;
  }

  /**
   * Avisos que piden atención (vacunas vencidas, internado, hallazgos).
   * items: [{ titulo, texto, color }]
   */
  avisos(items) {
    const lista = items.filter(Boolean);
    if (!lista.length) return this;
    lista.forEach((a) => {
      const anchoTitulo = Math.min(this.#ancho(a.titulo, 9, 'Helvetica-Bold') + 8, 170);
      const anchoTexto = ANCHO - 28 - anchoTitulo;
      const h = Math.max(this.#alto(a.texto, anchoTexto, 9), 11) + 14;
      this.asegurar(h + 6);
      const y = this.doc.y;
      this.#caja(M.izq, y, ANCHO, h, { relleno: fondo(a.color), radio: 5 });
      this.doc.save().rect(M.izq, y, 3.5, h).fill(a.color).restore();
      this.#texto(a.titulo, M.izq + 14, y + 7, { width: anchoTitulo, lineBreak: false }, { size: 9, font: 'Helvetica-Bold', color: a.color });
      this.#texto(a.texto, M.izq + 14 + anchoTitulo, y + 7, { width: anchoTexto }, { size: 9, color: C.tinta });
      this.doc.y = y + h + 6;
    });
    this.doc.x = M.izq;
    this.doc.y += 6;
    return this;
  }

  /**
   * Ficha principal del paciente: nombre grande, descripción y el tutor
   * a la derecha (con su código y cómo contactarlo).
   */
  fichaPaciente({ nombre, descripcion, datos = [], tutor }) {
    const pad = 18;
    const anchoIzq = ANCHO * 0.56;
    const anchoTxt = anchoIzq - pad * 2;
    const xDer = M.izq + anchoIzq + 18;
    const anchoDer = DER - xDer - pad;
    const altoNombre = this.#alto(nombre, anchoTxt, 24, 'Helvetica-Bold');
    const altoDesc = descripcion ? this.#alto(descripcion, anchoTxt, 10.5) + 4 : 0;
    // Datos breves en dos columnas debajo del nombre
    const lista = datos.filter(([, v]) => tieneTexto(v));
    const colW = (anchoTxt - 14) / 2;
    const filasDatos = [];
    for (let i = 0; i < lista.length; i += 2) filasDatos.push(lista.slice(i, i + 2));
    const altosDatos = filasDatos.map((f) => Math.max(...f.map(([, v]) => this.#alto(v, colW, 9.5, 'Helvetica-Bold'))) + 11 + 8);
    const altoDatos = altosDatos.length ? 14 + altosDatos.reduce((a, b) => a + b, 0) : 0;
    const contactos = (tutor.contactos || []).filter(tieneTexto);
    const altoTutor = 12 + this.#alto(tutor.nombre, anchoDer, 11.5, 'Helvetica-Bold') + (tutor.codigo ? 22 : 4)
      + contactos.reduce((s, c) => s + this.#alto(c, anchoDer, 9) + 3, 0);
    const h = Math.max(altoNombre + altoDesc + altoDatos + 4, altoTutor) + pad * 2;
    this.asegurar(h + 14);
    const y0 = this.doc.y;
    this.#caja(M.izq, y0, ANCHO, h, { relleno: C.papel, radio: 8 });

    this.#texto(nombre, M.izq + pad, y0 + pad, { width: anchoTxt }, { size: 24, font: 'Helvetica-Bold' });
    if (descripcion) this.#texto(descripcion, M.izq + pad, this.doc.y + 4, { width: anchoTxt }, { size: 10.5, color: C.secundario });
    let yd = y0 + pad + altoNombre + altoDesc + 14;
    filasDatos.forEach((f, fi) => {
      f.forEach(([k, v], ci) => {
        const x = M.izq + pad + ci * (colW + 14);
        this.#texto(k, x, yd, { width: colW, lineBreak: false }, { size: 7.5, color: C.apagado });
        this.#texto(v, x, yd + 10.5, { width: colW }, { size: 9.5, font: 'Helvetica-Bold' });
      });
      yd += altosDatos[fi];
    });

    this.doc.save().moveTo(M.izq + anchoIzq, y0 + pad).lineTo(M.izq + anchoIzq, y0 + h - pad).lineWidth(0.75).strokeColor(C.linea).stroke().restore();
    let y = y0 + pad;
    this.#texto('Tutor', xDer, y, { width: anchoDer, lineBreak: false }, { size: 7.5, color: C.apagado });
    y += 12;
    this.#texto(tutor.nombre, xDer, y, { width: anchoDer }, { size: 11.5, font: 'Helvetica-Bold' });
    y = this.doc.y + 4;
    if (tutor.codigo) {
      this.#pastilla(`Código ${tutor.codigo}`, xDer, y, C.marca, { size: 8 });
      y += 22;
    }
    contactos.forEach((c) => {
      this.#texto(c, xDer, y, { width: anchoDer }, { size: 9, color: C.secundario });
      y = this.doc.y + 3;
    });

    this.doc.x = M.izq;
    this.doc.y = y0 + h + 14;
    return this;
  }

  /** Ficha de datos (etiqueta arriba, valor abajo) en una caja de líneas finas. */
  datos(items, columnas = 3) {
    const lista = items.filter(([, v]) => tieneTexto(v));
    if (!lista.length) return this;
    const pad = 14;
    const gap = 16;
    const colW = (ANCHO - pad * 2 - gap * (columnas - 1)) / columnas;
    const filas = [];
    for (let i = 0; i < lista.length; i += columnas) filas.push(lista.slice(i, i + columnas));
    const altos = filas.map((f) => Math.max(...f.map(([, v]) => this.#alto(v, colW, 10, 'Helvetica-Bold'))) + 13);
    const total = altos.reduce((a, b) => a + b, 0) + (filas.length - 1) * 11 + pad * 2;
    this.asegurar(total);
    const y0 = this.doc.y;
    this.#caja(M.izq, y0, ANCHO, total, { borde: C.linea });
    let y = y0 + pad;
    filas.forEach((f, fi) => {
      f.forEach(([k, v], ci) => {
        const x = M.izq + pad + ci * (colW + gap);
        this.#texto(k, x, y, { width: colW, lineBreak: false }, { size: 7.5, color: C.apagado });
        this.#texto(v, x, y + 11, { width: colW }, { size: 10, font: 'Helvetica-Bold' });
      });
      y += altos[fi] + 11;
    });
    this.doc.x = M.izq;
    this.doc.y = y0 + total + 16;
    return this;
  }

  /**
   * Tabla con filas de alto variable (el texto se ajusta, nunca se corta),
   * filas alternadas y encabezado repetido en cada página.
   * columns: [{ h, w (fracción del ancho), align }]
   * celdas: texto o { text, sub, subColor, color, bold, pill }
   *   sub  → segunda línea pequeña (p. ej. especie bajo el nombre)
   *   pill → el texto va en una pastilla de color
   */
  tabla(columns, rows, { vacio = 'No hay registros.' } = {}) {
    const anchos = columns.map((c) => c.w * ANCHO);
    const padX = 7;
    const padY = 7;

    const dibujarEncabezado = () => {
      const h = 24;
      const y = this.doc.y;
      this.#caja(M.izq, y, ANCHO, h, { relleno: C.marcaClara, radio: 4 });
      let x = M.izq;
      columns.forEach((c, i) => {
        this.#texto(c.h, x + padX, y + 8, { width: anchos[i] - padX * 2, align: c.align || 'left', lineBreak: false, ellipsis: true }, { size: 8, font: 'Helvetica-Bold', color: C.marca });
        x += anchos[i];
      });
      this.doc.y = y + h + 2;
    };

    this.asegurar(24 + 34);
    dibujarEncabezado();

    if (!rows.length) {
      this.#texto(vacio, M.izq + padX, this.doc.y + 10, { width: ANCHO - padX * 2 }, { size: 9.5, color: C.apagado });
      this.doc.x = M.izq;
      this.doc.y += 20;
      return this;
    }

    const altoCelda = (c, w) => {
      if (c.pill) return 16;
      const principal = this.#alto(c.text ?? '—', w, 9.5, c.bold ? 'Helvetica-Bold' : 'Helvetica');
      return c.sub ? principal + 2 + this.#alto(c.sub, w, 8, c.subColor ? 'Helvetica-Bold' : 'Helvetica') : principal;
    };

    rows.forEach((row, ri) => {
      const celdas = row.map((c) => (c && typeof c === 'object' ? c : { text: c }));
      const alto = Math.max(...celdas.map((c, i) => altoCelda(c, anchos[i] - padX * 2))) + padY * 2;
      if (this.doc.y + alto > this.limite) {
        this.doc.addPage();
        dibujarEncabezado();
      }
      const y = this.doc.y;
      if (ri % 2 === 1) this.doc.save().rect(M.izq, y, ANCHO, alto).fill(C.papel).restore();
      let x = M.izq;
      celdas.forEach((c, i) => {
        const w = anchos[i] - padX * 2;
        const align = columns[i].align || 'left';
        const vacia = !tieneTexto(c.text);
        if (c.pill && !vacia) {
          this.#pastilla(c.text, align === 'right' ? x + padX + w : x + padX, y + padY - 1, c.color || C.secundario, { size: 8, alinear: align, anchoMax: w });
        } else {
          this.#texto(vacia ? '—' : c.text, x + padX, y + padY, { width: w, align }, {
            size: 9.5, font: c.bold ? 'Helvetica-Bold' : 'Helvetica', color: vacia ? C.apagado : (c.color || C.tinta),
          });
          if (c.sub && !vacia) this.#texto(c.sub, x + padX, this.doc.y + 2, { width: w, align }, { size: 8, color: c.subColor || C.apagado, font: c.subColor ? 'Helvetica-Bold' : 'Helvetica' });
        }
        x += anchos[i];
      });
      this.#linea(y + alto, M.izq, DER, C.lineaSuave, 0.5);
      this.doc.y = y + alto;
    });
    this.doc.x = M.izq;
    this.doc.y += 16;
    return this;
  }

  /**
   * Nota clínica: barra con fecha, estado y responsable; debajo cada campo
   * con su etiqueta. Solo se imprimen los campos con contenido; los
   * marcados como `destacar` (diagnósticos) van en negritas.
   * campos: [[etiqueta, valor, { destacar }]]
   */
  nota(titulo, responsable, campos, { estado: est } = {}) {
    const lista = campos.filter(([, v]) => tieneTexto(v));
    const etiquetaW = 124;
    const valorW = ANCHO - etiquetaW - 14;
    const primero = lista[0] ? this.#alto(lista[0][1], valorW, 9.5) : 0;
    this.asegurar(40 + primero);
    const y = this.doc.y;
    const hBarra = 26;
    this.#caja(M.izq, y, ANCHO, hBarra, { relleno: C.papel, radio: 5 });
    this.doc.save().rect(M.izq, y, 3.5, hBarra).fill(C.marca).restore();
    this.#texto(titulo, M.izq + 14, y + 8, { width: ANCHO * 0.55, lineBreak: false, ellipsis: true }, { size: 10.5, font: 'Helvetica-Bold' });
    let xDer = DER - 10;
    if (est) {
      const w = this.#pastilla(est.text, xDer, y + 5, est.color, { size: 7.5, alinear: 'right' });
      xDer -= w + 8;
    }
    if (responsable) this.#texto(responsable, M.izq + ANCHO * 0.4, y + 9, { width: xDer - (M.izq + ANCHO * 0.4), align: 'right', lineBreak: false, ellipsis: true }, { size: 8.5, color: C.secundario });
    this.doc.y = y + hBarra + 9;
    if (!lista.length) {
      this.#texto('Sin notas capturadas.', M.izq + 14, this.doc.y, { width: valorW }, { size: 9, color: C.apagado });
      this.doc.y += 6;
    }
    lista.forEach(([k, v, opts = {}]) => {
      const font = opts.destacar ? 'Helvetica-Bold' : 'Helvetica';
      const h = this.#alto(v, valorW, 9.5, font, { lineGap: 1.5 });
      this.asegurar(h + 7);
      const yy = this.doc.y;
      this.#texto(k, M.izq + 14, yy + 1, { width: etiquetaW - 18 }, { size: 8, color: C.apagado });
      this.#texto(v, M.izq + 14 + etiquetaW, yy, { width: valorW, lineGap: 1.5 }, { size: 9.5, font, color: opts.color || C.tinta });
      this.doc.y = yy + Math.max(h, 11) + 6;
    });
    this.doc.x = M.izq;
    this.doc.y += 12;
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
