/**
 * Datos del titular de Vai-Vet que aparecen en los Términos y en el
 * Aviso de privacidad. ÚNICO lugar donde se editan.
 *
 * Lo que va entre corchetes falta llenarlo antes de cobrar a clientes
 * reales (debe coincidir con tu alta en el SAT y con Stripe).
 *
 * VERSION_LEGAL cambia cada vez que se modifica el texto de cualquiera
 * de los dos documentos. El backend guarda qué versión aceptó cada
 * clínica (src/domain/Clinica.js → VERSION_TERMINOS: deben coincidir).
 */
export const EMPRESA = {
  nombreComercial: 'SC Studio',
  producto: 'Vai-Vet',
  titular: 'Agdiel Saldaña Capetillo',
  // Opcional: si queda vacío, los documentos no lo mencionan
  rfc: '',
  domicilio: 'Tuxtla Gutiérrez, Chiapas, México',
  correo: '[correo de contacto]',
  jurisdiccion: 'Tuxtla Gutiérrez, Chiapas',
  sitio: 'https://vaivet.onrender.com',
};

export const VERSION_LEGAL = '2026-11-30';
export const FECHA_LEGAL = '30 de noviembre de 2026';
