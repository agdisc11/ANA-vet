/**
 * Formatos compartidos de fecha y dinero.
 *
 * Antes cada vista formateaba a su manera ("15/9/2026", "15 sept 2026",
 * "15 de septiembre de 2026"…). Ahora:
 *   - fechaCorta: datos en tablas, tarjetas y paneles → "15 sep 2026"
 *   - fechaLarga: dentro de frases → "15 de septiembre de 2026"
 * Son los mismos formatos que usan los PDFs del backend.
 */

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/**
 * Acepta Date o texto ISO. De un texto toma solo "AAAA-MM-DD" y lo lee
 * como fecha LOCAL: las columnas DATE llegan como medianoche del servidor
 * en UTC, y leerlas con new Date() corre el día si el servidor está en
 * otra zona horaria (p. ej. UTC en AWS).
 */
export function aFecha(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  const s = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fechaCorta(v, vacio = '—') {
  const d = aFecha(v);
  return d ? `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}` : vacio;
}

export function fechaLarga(v, vacio = '—') {
  const d = aFecha(v);
  return d ? `${d.getDate()} de ${MESES_LARGOS[d.getMonth()]} de ${d.getFullYear()}` : vacio;
}

const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export function dinero(n) {
  const x = Number(n);
  return MXN.format(Number.isNaN(x) ? 0 : x);
}
