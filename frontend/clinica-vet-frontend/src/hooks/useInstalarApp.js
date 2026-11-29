import { useEffect, useState } from 'react';

/**
 * Botón "Instalar app": Chrome, Edge y Android avisan con el evento
 * `beforeinstallprompt` cuando la app se puede instalar; se guarda para
 * lanzarlo cuando el usuario lo pida. En iPhone no existe ese evento (allá
 * se instala con Compartir → Agregar a inicio), así que el botón no sale.
 * El evento se captura a nivel módulo: puede llegar antes de que monte
 * el menú.
 */
let aviso = null;
const oyentes = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    aviso = e;
    oyentes.forEach((f) => f(true));
  });
  window.addEventListener('appinstalled', () => {
    aviso = null;
    oyentes.forEach((f) => f(false));
  });
}

export function useInstalarApp() {
  const [disponible, setDisponible] = useState(Boolean(aviso));
  useEffect(() => {
    oyentes.add(setDisponible);
    return () => oyentes.delete(setDisponible);
  }, []);
  const instalar = async () => {
    if (!aviso) return;
    aviso.prompt();
    await aviso.userChoice;
    aviso = null;
    setDisponible(false);
  };
  return { disponible, instalar };
}
