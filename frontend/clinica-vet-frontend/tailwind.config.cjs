/**
 * Tokens de diseño de Vai-Vet — dirección "Ficha clínica".
 *
 * En vez de reescribir ~1,700 clases a mano, las familias de color que ya
 * usa el código se REDEFINEN aquí con la paleta nueva:
 *
 *   slate                       → neutro (papel, líneas, tinta)
 *   violet/purple/indigo/fuchsia → cacao, el color de marca (ojos y nariz
 *                                  del chihuahua del logo)
 *   blue/sky                    → azul tinta: lo programado / informativo
 *   emerald/green               → verde: atendido, alta, OK
 *   teal                        → salvia: administración de la clínica
 *   amber/orange/yellow         → ocre: en espera, pendiente
 *   red/rose/pink               → rojo clínico: alertas y acciones destructivas
 *
 * Regla: el color se reserva para estados. La marca (cacao) solo marca
 * la acción principal y la navegación activa.
 */

const neutro = {
  50: '#F7F7F5',
  100: '#EFEEEB',
  200: '#E3E1DC',
  300: '#CCC9C2',
  400: '#A29E96',
  500: '#7B776F',
  600: '#5F5B55',
  700: '#48453F',
  800: '#2F2D2A',
  900: '#1F1E1C',
  950: '#151413',
};

const cacao = {
  50: '#F8F4F1',
  100: '#F0E7E0',
  200: '#E0CDBF',
  300: '#C8A893',
  400: '#AB8268',
  500: '#8C624A',
  600: '#714B37',
  700: '#5C3C2C',
  800: '#472E22',
  900: '#35231A',
  950: '#211510',
};

const azul = {
  50: '#F2F5FA',
  100: '#E2E9F4',
  200: '#C5D3E8',
  300: '#9BB2D5',
  400: '#6E8BBD',
  500: '#4D6BA2',
  600: '#3C5788',
  700: '#31476F',
  800: '#2A3B5B',
  900: '#24314B',
  950: '#161E30',
};

const verde = {
  50: '#F1F7F2',
  100: '#DEEEE1',
  200: '#BEDCC4',
  300: '#91C29C',
  400: '#62A273',
  500: '#418556',
  600: '#316B43',
  700: '#285637',
  800: '#22452E',
  900: '#1C3926',
  950: '#0F2115',
};

const salvia = {
  50: '#F3F6F5',
  100: '#E2EAE7',
  200: '#C5D5D0',
  300: '#9DB9B0',
  400: '#749A8F',
  500: '#577E73',
  600: '#44665D',
  700: '#38534C',
  800: '#2F443F',
  900: '#283935',
  950: '#16201E',
};

const ocre = {
  50: '#FBF6EC',
  100: '#F5E9CC',
  200: '#EBD29A',
  300: '#DFB765',
  400: '#D19E3E',
  500: '#B98327',
  600: '#96671D',
  700: '#774F1A',
  800: '#5F3F19',
  900: '#4F3518',
  950: '#2D1C0A',
};

const rojo = {
  50: '#FBF3F2',
  100: '#F6E1DE',
  200: '#EDC3BD',
  300: '#E0998F',
  400: '#CF6B5F',
  500: '#BC4A3D',
  600: '#A1372C',
  700: '#852D25',
  800: '#6D2822',
  900: '#5B2420',
  950: '#31100D',
};

module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Atkinson Hyperlegible Next"',
          '"Atkinson Hyperlegible"',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'sans-serif',
        ],
      },
      colors: {
        slate: neutro,
        gray: neutro,
        zinc: neutro,
        violet: cacao,
        purple: cacao,
        indigo: cacao,
        fuchsia: cacao,
        brand: cacao,
        blue: azul,
        sky: azul,
        cyan: azul,
        emerald: verde,
        green: verde,
        teal: salvia,
        amber: ocre,
        orange: ocre,
        yellow: ocre,
        red: rojo,
        rose: rojo,
        pink: rojo,
      },
      // Jerarquía de radios: controles 6px, paneles 8–10px. Antes todo era
      // rounded-xl/2xl y la interfaz se leía como un kit de tarjetas.
      borderRadius: {
        lg: '6px',
        xl: '8px',
        '2xl': '10px',
        '3xl': '12px',
      },
      // Sin halos: los paneles se separan con bordes, no con sombras.
      // Solo lo que flota (modales, menús, toasts) conserva una sombra.
      boxShadow: {
        sm: 'none',
        DEFAULT: 'none',
        md: '0 1px 2px rgb(31 30 28 / 0.06)',
        card: 'none',
        lg: '0 8px 24px -8px rgb(31 30 28 / 0.18)',
        xl: '0 12px 32px -10px rgb(31 30 28 / 0.22)',
        '2xl': '0 20px 48px -16px rgb(31 30 28 / 0.30)',
      },
    },
  },
  plugins: [],
};
