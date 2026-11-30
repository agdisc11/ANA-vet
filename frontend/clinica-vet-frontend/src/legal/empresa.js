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
  nombreComercial: 'SC Studios',
  producto: 'Vai-Vet',
  titular: '[Nombre completo del titular, como aparece en tu RFC]',
  rfc: '[RFC]',
  domicilio: '[Ciudad y estado]',
  correo: '[correo de contacto]',
  jurisdiccion: '[ciudad]',
  sitio: 'https://vaivet.onrender.com',
};

export const VERSION_LEGAL = '2026-11-30';
export const FECHA_LEGAL = '30 de noviembre de 2026';
