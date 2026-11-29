import API from '../api';

/**
 * Descargas de reportes PDF. Único lugar del frontend que sabe cómo pedir
 * un blob al backend y disparar la descarga en el navegador.
 *
 * El nombre del archivo lo decide el backend (Content-Disposition), así el
 * PDF se llama igual se descargue desde donde se descargue.
 */
function nombreDesdeCabecera(res, respaldo) {
  const cd = res.headers?.['content-disposition'] || '';
  const m = cd.match(/filename="?([^";]+)"?/i);
  return m ? m[1] : respaldo;
}

async function descargarPdf(ruta, respaldo) {
  const res = await API.get(ruta, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', nombreDesdeCabecera(res, respaldo));
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export const reportsService = {
  descargarExpediente: (pacienteId, nombre = 'paciente') =>
    descargarPdf(`/reports/expediente/${pacienteId}`, `vaivet_expediente_${String(nombre).replace(/\s+/g, '_').toLowerCase()}.pdf`),
  descargarReporte: (tipo) => descargarPdf(`/reports/${tipo}`, `vaivet_${tipo}.pdf`),
};
