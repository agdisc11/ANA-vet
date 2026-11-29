import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Modal } from './ui';
import { useToast } from '../context/ToastContext';
import { carnetService, urlCarnet } from '../services/carnetService';
import { mensajeError } from '../lib/queryClient';
import { useAuth } from '../context/AuthContext';
import { crearDocumento, obtenerMembrete, nombreArchivo, C } from '../lib/documentoPdf';

/**
 * Modal para compartir el carnet de vacunación (Fase 3.5).
 * Genera el enlace público, su QR (imprimible) y ofrece copiarlo o
 * mandarlo por WhatsApp. Permite revocar el enlace anterior.
 */
export default function CarnetCompartir({ open, onClose, pacienteId, pacienteNombre }) {
  const toast = useToast();
  const { user, tipo } = useAuth();
  const [token, setToken] = useState(null);
  const [qr, setQr] = useState(null);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (!open || !pacienteId) return;
    let activo = true;
    setCargando(true);
    carnetService.obtenerEnlace(pacienteId)
      .then(({ token }) => { if (activo) setToken(token); })
      .catch((e) => { if (activo) toast.error(mensajeError(e, 'No se pudo generar el carnet')); })
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, [open, pacienteId, toast]);

  // El QR se regenera cada vez que cambia el token
  useEffect(() => {
    if (!token) { setQr(null); return; }
    QRCode.toDataURL(urlCarnet(token), { width: 320, margin: 1, color: { dark: '#1F1E1C', light: '#ffffff' } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [token]);

  const enlace = token ? urlCarnet(token) : '';

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enlace);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar');
    }
  };

  const compartirWhatsApp = () => {
    const texto = encodeURIComponent(
      `Aquí está el carnet de vacunación digital de ${pacienteNombre}:\n${enlace}`
    );
    window.open(`https://wa.me/?text=${texto}`, '_blank', 'noopener');
  };

  const regenerar = async () => {
    try {
      const { token: nuevo } = await carnetService.regenerar(pacienteId);
      setToken(nuevo);
      toast.success('Enlace anterior revocado');
    } catch (e) {
      toast.error(mensajeError(e, 'No se pudo regenerar el enlace'));
    }
  };

  // PDF de una hoja para imprimir y entregar al tutor
  const descargarPdf = async () => {
    if (!qr) return;
    try {
      const membrete = await obtenerMembrete(tipo === 'clinica' ? user?.nombre : user?.clinica_nombre);
      const d = await crearDocumento({
        titulo: `Carnet de vacunación de ${pacienteNombre}`,
        subtitulo: 'Carnet digital para el tutor',
        membrete,
      });
      d.parrafo(`Escanea el código con la cámara del celular para ver las vacunas de ${pacienteNombre} y la fecha de su próximo refuerzo. No necesitas cuenta ni contraseña.`, { size: 11, c: C.tinta });
      const lado = 220;
      const x = d.M + (d.ANCHO - lado) / 2;
      d.y += 18;
      d.doc.setDrawColor(...C.linea);
      d.doc.setLineWidth(0.75);
      d.doc.roundedRect(x - 16, d.y - 16, lado + 32, lado + 32, 6, 6, 'S');
      d.doc.addImage(qr, 'PNG', x, d.y, lado, lado, undefined, 'FAST');
      d.y += lado + 40;
      d.texto('Si no puedes escanearlo, abre esta dirección:', d.M + d.ANCHO / 2, d.y, { size: 9, c: C.apagado, align: 'center' });
      d.texto(d.doc.splitTextToSize(enlace, d.ANCHO), d.M + d.ANCHO / 2, d.y + 16, { size: 9, c: C.secundario, align: 'center' });
      d.guardar(nombreArchivo('carnet', pacienteNombre));
    } catch {
      toast.error('No se pudo generar el PDF del carnet');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Carnet de vacunación digital"
      maxWidth="max-w-sm"
      footer={
        <>
          <button onClick={copiar} disabled={!token} className="btn-secondary flex-1">Copiar</button>
          <button
            onClick={compartirWhatsApp}
            disabled={!token}
            className="btn-success flex-1 disabled:opacity-40"
          >
            WhatsApp
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
        Comparte este código con el tutor de <strong className="text-slate-700 dark:text-slate-300">{pacienteNombre}</strong>.
        Podrá ver las vacunas desde su celular, sin cuenta ni contraseña.
      </p>

      <div className="flex flex-col items-center">
        {cargando || !qr ? (
          <div className="w-[220px] h-[220px] rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        ) : (
          <img src={qr} alt={`Código QR del carnet de ${pacienteNombre}`} className="w-[220px] h-[220px] rounded-xl border border-slate-200 dark:border-slate-700" />
        )}

        {token && (
          <p className="mt-3 w-full break-all text-center text-xs text-slate-500 dark:text-slate-400">
            {enlace}
          </p>
        )}
      </div>

      <div className="mt-4 flex items-center justify-center gap-4 text-xs">
        <button onClick={descargarPdf} disabled={!qr} className="font-semibold text-violet-700 hover:underline disabled:opacity-40 dark:text-violet-300">
          Descargar PDF para imprimir
        </button>
        <button onClick={regenerar} disabled={!token} className="font-medium text-slate-500 hover:text-red-700 disabled:opacity-40 dark:hover:text-red-300">
          Revocar y generar nuevo
        </button>
      </div>
    </Modal>
  );
}
